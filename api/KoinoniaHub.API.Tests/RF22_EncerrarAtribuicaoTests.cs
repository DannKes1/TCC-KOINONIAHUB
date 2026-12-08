using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // RF22 / CSU18 FA1 (encerrar atribuição): o encerramento grava a data de fim, a
    // atribuição deixa de ser ativa, continua consultável pela turma (histórico) e o
    // Professor perde o acesso à turma. RNF 21.1: criar, editar e encerrar atribuição são
    // da gestão; o Professor recebe 403 e nada muda.
    public class RF22_EncerrarAtribuicaoTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF22_EncerrarAtribuicaoTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task Encerrar_GravaDataDeFim_MantemNoHistoricoETiraOAcessoDoProfessor()
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf22enc");
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);
            var atribuicaoId = await AtribuicaoDoProfessorAsync(cenario.ProfessorPessoaId);

            Assert.Equal(HttpStatusCode.OK,
                (await professor.GetAsync($"/api/materias?departamentoId={cenario.TurmaComAtribuicaoId}")).StatusCode);

            var antes = DateTime.UtcNow.AddSeconds(-1);
            var resposta = await admin.PatchAsync($"/api/atribuicoes/{atribuicaoId}/encerrar", content: null);
            var depois = DateTime.UtcNow.AddSeconds(1);

            Assert.Equal(HttpStatusCode.NoContent, resposta.StatusCode);
            var gravada = await LerAsync(db => db.Atribuicoes.AsNoTracking().SingleAsync(a => a.Id == atribuicaoId));
            Assert.False(gravada.Ativo);
            Assert.NotNull(gravada.DataFim);
            Assert.InRange(gravada.DataFim!.Value, antes, depois);

            // Histórico: a encerrada continua na listagem da turma, com a data de fim.
            var lista = await admin.GetAsync($"/api/atribuicoes/departamento/{cenario.TurmaComAtribuicaoId}?ativo=false");
            Assert.Equal(HttpStatusCode.OK, lista.StatusCode);
            using (var json = JsonDocument.Parse(await lista.Content.ReadAsStringAsync()))
            {
                var item = Assert.Single(json.RootElement.EnumerateArray());
                Assert.Equal(atribuicaoId, item.GetProperty("id").GetInt32());
                Assert.False(item.GetProperty("ativo").GetBoolean());
                Assert.Equal(JsonValueKind.String, item.GetProperty("dataFim").ValueKind);
            }

            // Sem atribuição ativa, o Professor deixa de operar a turma.
            Assert.Equal(HttpStatusCode.Forbidden,
                (await professor.GetAsync($"/api/materias?departamentoId={cenario.TurmaComAtribuicaoId}")).StatusCode);
        }

        [Fact]
        public async Task CriarEditarEEncerrar_ComoProfessor_Retorna403ENadaMuda()
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf21prof");
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);
            var atribuicaoId = await AtribuicaoDoProfessorAsync(cenario.ProfessorPessoaId);

            var criar = await professor.PostAsJsonAsync("/api/atribuicoes", new
            {
                PessoaId = cenario.ProfessorPessoaId,
                DepartamentoId = cenario.TurmaSemAtribuicaoId,
                Funcao = "Professor",
                Ativo = true
            });
            var editar = await professor.PutAsJsonAsync($"/api/atribuicoes/{atribuicaoId}", new { Funcao = "Auxiliar", Ativo = true });
            var encerrar = await professor.PatchAsync($"/api/atribuicoes/{atribuicaoId}/encerrar", content: null);

            Assert.Equal(HttpStatusCode.Forbidden, criar.StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, editar.StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, encerrar.StatusCode);

            var atribuicoes = await LerAsync(db => db.Atribuicoes.AsNoTracking()
                .Where(a => a.PessoaId == cenario.ProfessorPessoaId).ToListAsync());
            var unica = Assert.Single(atribuicoes);
            Assert.True(unica.Ativo);
            Assert.Null(unica.DataFim);
            Assert.Equal("Professor", unica.Funcao);
        }

        private Task<int> AtribuicaoDoProfessorAsync(int pessoaId) =>
            LerAsync(db => db.Atribuicoes.Where(a => a.PessoaId == pessoaId).Select(a => a.Id).SingleAsync());

        private async Task<T> LerAsync<T>(Func<KoinoniaHubDbContext, Task<T>> consulta)
        {
            using var escopo = _fabrica.Services.CreateScope();
            return await consulta(escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>());
        }
    }
}
