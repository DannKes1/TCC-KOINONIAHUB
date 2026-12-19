using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // Escritas de pessoas, parentescos e importação só pela gestão (RNFs 7.1, 7.2, 8.1, 8.2, 9.1,
    // 12.1 e 41.1). Até 19/12/2026 a restrição estava testada só na leitura (GET /api/pessoas e
    // RF11_PessoaAcessoTests) e na tela. Professor e Usuario recebem 403 e nada muda no banco. O alvo
    // é uma pessoa que a própria conta pode ler (o aluno da turma do Professor, a pessoa da conta do
    // Usuario), para o 403 vir do perfil e não da falta de acesso à pessoa.
    public class RF7_RF12_RF41_EscritaSoDaGestaoTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF7_RF12_RF41_EscritaSoDaGestaoTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Theory]
        [InlineData("Professor")]
        [InlineData("Usuario")]
        public async Task Pessoas_CadastrarEditarEInativar_SemPerfilDeGestao_Retorna403ENadaMuda(string perfil)
        {
            var sufixo = $"rf7e{perfil[0]}".ToLowerInvariant();
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, sufixo);
            var (cliente, alvoId) = await ClienteEAlvoAsync(cenario, perfil);
            var (nomeAntes, situacaoAntes) = await LerPessoaAsync(alvoId);

            var cadastro = await cliente.PostAsJsonAsync("/api/pessoas", new { Nome = $"Pessoa Nova {sufixo}", Situacao = "Ativo" });
            var edicao = await cliente.PutAsJsonAsync($"/api/pessoas/{alvoId}", new { Nome = $"Nome Alterado {sufixo}", Situacao = "Ativo" });
            var inativacao = await cliente.PutAsJsonAsync($"/api/pessoas/{alvoId}", new { Nome = nomeAntes, Situacao = "Inativo" });

            Assert.Equal(HttpStatusCode.Forbidden, cadastro.StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, edicao.StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, inativacao.StatusCode);
            Assert.Equal(0, await ContarPessoasAsync($"Pessoa Nova {sufixo}"));
            Assert.Equal((nomeAntes, situacaoAntes), await LerPessoaAsync(alvoId));
            Assert.Equal("Ativo", situacaoAntes);
        }

        [Theory]
        [InlineData("Professor")]
        [InlineData("Usuario")]
        public async Task Parentescos_AdicionarERemover_SemPerfilDeGestao_Retorna403ENadaMuda(string perfil)
        {
            var sufixo = $"rf12e{perfil[0]}".ToLowerInvariant();
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, sufixo);
            var (cliente, alvoId) = await ClienteEAlvoAsync(cenario, perfil);
            // O parentesco da semente (Aluno Dentro, mãe = Responsavel) é o que a conta tenta remover.
            var parentescoId = await IdDoParentescoDaSementeAsync(cenario.AlunoDentroId);
            var antes = await ContarParentescosAsync(cenario.IgrejaId);

            var adicao = await cliente.PostAsJsonAsync($"/api/pessoas/{alvoId}/parentescos",
                new { ParenteId = cenario.AlunoForaId, TipoRelacionamento = "Irmão(ã)" });
            var remocao = await cliente.DeleteAsync($"/api/pessoas/{cenario.AlunoDentroId}/parentescos/{parentescoId}");

            Assert.Equal(HttpStatusCode.Forbidden, adicao.StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, remocao.StatusCode);
            Assert.Equal(antes, await ContarParentescosAsync(cenario.IgrejaId));
            Assert.Equal(parentescoId, await IdDoParentescoDaSementeAsync(cenario.AlunoDentroId));
        }

        [Theory]
        [InlineData("Professor")]
        [InlineData("Usuario")]
        public async Task Importar_SemPerfilDeGestao_Retorna403ENenhumaPessoaCriada(string perfil)
        {
            var sufixo = $"rf41e{perfil[0]}".ToLowerInvariant();
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, sufixo);
            var (cliente, _) = await ClienteEAlvoAsync(cenario, perfil);

            var csv = $"Nome;Celular\nImportada Um {sufixo};69999990010\nImportada Dois {sufixo};69999990011\n";
            using var formulario = new MultipartFormDataContent();
            var arquivo = new ByteArrayContent(Encoding.UTF8.GetBytes(csv));
            arquivo.Headers.ContentType = new MediaTypeHeaderValue("text/csv");
            formulario.Add(arquivo, "arquivo", "pessoas.csv");

            var resposta = await cliente.PostAsync("/api/pessoas/importar", formulario);

            Assert.Equal(HttpStatusCode.Forbidden, resposta.StatusCode);
            Assert.Equal(0, await ContarPessoasAsync($"Importada Um {sufixo}") + await ContarPessoasAsync($"Importada Dois {sufixo}"));
        }

        // Professor: o aluno da turma em que tem atribuição. Usuario: a pessoa da própria conta.
        // Antes de tentar escrever, a conta lê o alvo (200), o que prova que o 403 é do perfil.
        private async Task<(HttpClient cliente, int alvoId)> ClienteEAlvoAsync(CenarioAcessoPessoa cenario, string perfil)
        {
            var (email, alvoId) = perfil == "Professor"
                ? (cenario.EmailProfessor, cenario.AlunoDentroId)
                : (cenario.EmailUsuarioComum, cenario.UsuarioComumPessoaId);
            var cliente = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, email);
            Assert.Equal(HttpStatusCode.OK, (await cliente.GetAsync($"/api/pessoas/{alvoId}")).StatusCode);
            return (cliente, alvoId);
        }

        private async Task<(string nome, string situacao)> LerPessoaAsync(int pessoaId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            var pessoa = await db.Pessoas.AsNoTracking().SingleAsync(p => p.Id == pessoaId);
            return (pessoa.Nome, pessoa.Situacao);
        }

        private async Task<int> ContarPessoasAsync(string nome)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            return await db.Pessoas.CountAsync(p => p.Nome == nome);
        }

        private async Task<int> ContarParentescosAsync(int igrejaId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            return await db.Parentescos.CountAsync(p => p.Pessoa.IgrejaId == igrejaId);
        }

        private async Task<int> IdDoParentescoDaSementeAsync(int alunoDentroId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            return await db.Parentescos.Where(p => p.PessoaId == alunoDentroId).Select(p => p.Id).SingleAsync();
        }
    }
}
