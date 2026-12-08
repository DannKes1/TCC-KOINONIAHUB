using System.Net;
using System.Text.Json;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // RNF 21.4 aplicada às consultas de turma e de atribuição: o perfil habilita a área de
    // operação e a atribuição ativa define as turmas.
    // - GET /api/atribuicoes e GET /api/atribuicoes/{id}: só a gestão (RNFs 21.1 e 23.1).
    // - GET /api/atribuicoes/departamento/{id} e GET /api/departamentos/{id}: gestão ou
    //   perfil Professor com atribuição ativa na turma; turma inexistente → 404. O perfil da
    //   conta dos colegas (perfilConta) vai só para a gestão (RNF 21.5).
    // - GET /api/departamentos: a conta de perfil Usuário recebe lista vazia, mesmo com
    //   atribuição; o Professor, só as turmas da sua atribuição (RF19_ListarTurmasTests).
    public class RF21_AcessoTurmaEAtribuicoesTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF21_AcessoTurmaEAtribuicoesTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task AtribuicoesDaIgrejaEPorId_SoAGestao()
        {
            var (cenario, admin, professor, usuario) = await PrepararAsync("rf21acA");
            var atribuicaoId = await AtribuicaoDoProfessorAsync(cenario.ProfessorPessoaId);

            Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync("/api/atribuicoes")).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync($"/api/atribuicoes/{atribuicaoId}")).StatusCode);

            foreach (var (cliente, quem) in new[] { (professor, "Professor"), (usuario, "Usuario") })
            {
                Assert.True(HttpStatusCode.Forbidden == (await cliente.GetAsync("/api/atribuicoes")).StatusCode, quem);
                Assert.True(HttpStatusCode.Forbidden == (await cliente.GetAsync($"/api/atribuicoes/{atribuicaoId}")).StatusCode, quem);
            }
        }

        [Fact]
        public async Task AtribuicoesDaTurma_GestaoEProfessorDaTurma_DemaisRecebem403()
        {
            var (cenario, admin, professor, usuario) = await PrepararAsync("rf21acB");

            var doProfessor = await professor.GetAsync($"/api/atribuicoes/departamento/{cenario.TurmaComAtribuicaoId}?ativo=true");
            Assert.Equal(HttpStatusCode.OK, doProfessor.StatusCode);
            using (var json = JsonDocument.Parse(await doProfessor.Content.ReadAsStringAsync()))
                Assert.Contains(json.RootElement.EnumerateArray(), a => a.GetProperty("pessoaId").GetInt32() == cenario.ProfessorPessoaId);

            Assert.Equal(HttpStatusCode.OK,
                (await admin.GetAsync($"/api/atribuicoes/departamento/{cenario.TurmaSemAtribuicaoId}")).StatusCode);

            var foraDaTurma = await professor.GetAsync($"/api/atribuicoes/departamento/{cenario.TurmaSemAtribuicaoId}");
            var perfilUsuario = await usuario.GetAsync($"/api/atribuicoes/departamento/{cenario.TurmaComAtribuicaoId}");
            var inexistente = await admin.GetAsync("/api/atribuicoes/departamento/999999");

            Assert.Equal(HttpStatusCode.Forbidden, foraDaTurma.StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, perfilUsuario.StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, inexistente.StatusCode);
            Assert.False(string.IsNullOrWhiteSpace(await MensagemAsync(foraDaTurma)));
        }

        // RNF 21.5: o perfil da conta de cada pessoa da equipe vai só para a gestão (aviso da
        // aba Atribuições); o professor da turma recebe a equipe com nome e função, sem o perfil.
        [Fact]
        public async Task AtribuicoesDaTurma_PerfilContaSoParaAGestao()
        {
            var (cenario, admin, professor, _) = await PrepararAsync("rf21acF");
            var rota = $"/api/atribuicoes/departamento/{cenario.TurmaComAtribuicaoId}?ativo=true";

            using (var json = JsonDocument.Parse(await (await admin.GetAsync(rota)).Content.ReadAsStringAsync()))
            {
                var perfis = json.RootElement.EnumerateArray()
                    .Select(a => a.GetProperty("perfilConta").GetString()).OrderBy(p => p).ToArray();
                Assert.Equal(new[] { "Professor", "Usuario" }, perfis);
            }

            var doProfessor = await professor.GetAsync(rota);
            Assert.Equal(HttpStatusCode.OK, doProfessor.StatusCode);
            using (var json = JsonDocument.Parse(await doProfessor.Content.ReadAsStringAsync()))
            {
                var equipe = json.RootElement.EnumerateArray().ToList();
                Assert.Equal(2, equipe.Count);
                Assert.All(equipe, a =>
                {
                    Assert.Equal(JsonValueKind.Null, a.GetProperty("perfilConta").ValueKind);
                    Assert.False(string.IsNullOrWhiteSpace(a.GetProperty("pessoaNome").GetString()));
                    Assert.False(string.IsNullOrWhiteSpace(a.GetProperty("funcao").GetString()));
                });
            }
        }

        [Fact]
        public async Task Turma_GestaoEProfessorDaTurma_DemaisRecebem403()
        {
            var (cenario, admin, professor, usuario) = await PrepararAsync("rf21acC");

            var daTurma = await professor.GetAsync($"/api/departamentos/{cenario.TurmaComAtribuicaoId}");
            Assert.Equal(HttpStatusCode.OK, daTurma.StatusCode);
            using (var json = JsonDocument.Parse(await daTurma.Content.ReadAsStringAsync()))
                Assert.Equal("Turma A rf21acC", json.RootElement.GetProperty("nome").GetString());

            Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync($"/api/departamentos/{cenario.TurmaSemAtribuicaoId}")).StatusCode);

            var foraDaTurma = await professor.GetAsync($"/api/departamentos/{cenario.TurmaSemAtribuicaoId}");
            var perfilUsuario = await usuario.GetAsync($"/api/departamentos/{cenario.TurmaComAtribuicaoId}");

            Assert.Equal(HttpStatusCode.Forbidden, foraDaTurma.StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, perfilUsuario.StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync("/api/departamentos/999999")).StatusCode);
        }

        // Isolamento por igreja nas rotas de atribuição: para a gestão de outra igreja, a turma e
        // a atribuição não existem (404), como em /api/departamentos/{id}.
        [Fact]
        public async Task AtribuicoesDeOutraIgreja_Retorna404()
        {
            var (cenario, _, _, _) = await PrepararAsync("rf21acE");
            var outraIgreja = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf21acE2");
            var adminDaOutra = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, outraIgreja.EmailAdmin);
            var atribuicaoId = await AtribuicaoDoProfessorAsync(cenario.ProfessorPessoaId);

            Assert.Equal(HttpStatusCode.NotFound,
                (await adminDaOutra.GetAsync($"/api/atribuicoes/departamento/{cenario.TurmaComAtribuicaoId}")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound,
                (await adminDaOutra.GetAsync($"/api/atribuicoes/{atribuicaoId}")).StatusCode);

            var daIgreja = await adminDaOutra.GetAsync("/api/atribuicoes");
            Assert.Equal(HttpStatusCode.OK, daIgreja.StatusCode);
            using var json = JsonDocument.Parse(await daIgreja.Content.ReadAsStringAsync());
            Assert.DoesNotContain(json.RootElement.EnumerateArray(), a => a.GetProperty("id").GetInt32() == atribuicaoId);
        }

        [Fact]
        public async Task ListarTurmas_PerfilUsuarioComAtribuicao_RecebeListaVazia()
        {
            var (cenario, _, professor, usuario) = await PrepararAsync("rf21acD");

            var doUsuario = await usuario.GetAsync("/api/departamentos");
            var doProfessor = await professor.GetAsync("/api/departamentos");

            Assert.Equal(HttpStatusCode.OK, doUsuario.StatusCode);
            using (var json = JsonDocument.Parse(await doUsuario.Content.ReadAsStringAsync()))
                Assert.Equal(0, json.RootElement.GetArrayLength());

            using (var json = JsonDocument.Parse(await doProfessor.Content.ReadAsStringAsync()))
                Assert.Equal(new[] { cenario.TurmaComAtribuicaoId },
                    json.RootElement.EnumerateArray().Select(t => t.GetProperty("id").GetInt32()).ToArray());
        }

        // Cenário comum: a conta de perfil Usuário tem atribuição ativa (Auxiliar) na mesma
        // turma do Professor; é a atribuição que a RNF 21.4 manda ignorar.
        private async Task<(CenarioAcessoPessoa cenario, HttpClient admin, HttpClient professor, HttpClient usuario)> PrepararAsync(string sufixo)
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, sufixo);
            var (emailUsuario, _) = await CenarioAcessoPessoa.CriarContaAsync(
                _fabrica, cenario.IgrejaId, "Usuario", $"{sufixo}u", cenario.TurmaComAtribuicaoId, "Auxiliar");

            return (
                cenario,
                await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin),
                await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor),
                await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, emailUsuario));
        }

        private async Task<int> AtribuicaoDoProfessorAsync(int pessoaId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            return await db.Atribuicoes.Where(a => a.PessoaId == pessoaId).Select(a => a.Id).SingleAsync();
        }

        private static async Task<string?> MensagemAsync(HttpResponseMessage resposta)
        {
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.GetProperty("mensagem").GetString();
        }
    }
}
