using System.Net;
using System.Text.Json;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // RF3 / RF5 / RF6: a pessoa que é aluno(a) e professor(a) da mesma turma. O vínculo da
    // atribuição continua em "vinculo", e o campo aditivo "matriculado" informa a matrícula
    // ativa, para o Painel e Minhas Turmas mostrarem também o vínculo de aluno e a Minha
    // frequência, que a API já atende.
    public class RF5_AlunoEProfessorNaMesmaTurmaTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF5_AlunoEProfessorNaMesmaTurmaTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task MinhasTurmas_ProfessorMatriculadoNaPropriaTurma_InformaMatriculado()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf5mat1");
            await MatricularAsync(cenario.IgrejaId, cenario.TurmaId, cenario.ProfessorPessoaId);
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);

            var item = Assert.Single(await LerMinhasTurmasAsync(professor));
            Assert.Equal(cenario.TurmaId, item.GetProperty("departamentoId").GetInt32());
            Assert.Equal("Professor", item.GetProperty("vinculo").GetString());
            Assert.True(item.GetProperty("matriculado").GetBoolean());

            var frequencia = await professor.GetAsync($"/api/relatorios/ebd/minha-frequencia?departamentoId={cenario.TurmaId}");
            Assert.Equal(HttpStatusCode.OK, frequencia.StatusCode);
        }

        [Fact]
        public async Task MinhasTurmas_SoProfessorOuSoAluno_MatriculadoDizAVerdade()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf5mat2");
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);
            var emailAluno = await CenarioAula.CriarUsuarioDaMatriculaAsync(_fabrica, cenario.MatriculaAId, "rf5mat2");
            var aluno = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, emailAluno);

            var doProfessor = Assert.Single(await LerMinhasTurmasAsync(professor));
            Assert.Equal("Professor", doProfessor.GetProperty("vinculo").GetString());
            Assert.False(doProfessor.GetProperty("matriculado").GetBoolean());

            var doAluno = Assert.Single(await LerMinhasTurmasAsync(aluno));
            Assert.Equal("Aluno", doAluno.GetProperty("vinculo").GetString());
            Assert.True(doAluno.GetProperty("matriculado").GetBoolean());
        }

        private async Task MatricularAsync(int igrejaId, int turmaId, int pessoaId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            db.Add(new AlunoDepartamento { PessoaId = pessoaId, DepartamentoId = turmaId });
            await db.SaveChangesAsync();
        }

        private static async Task<List<JsonElement>> LerMinhasTurmasAsync(HttpClient cliente)
        {
            var resposta = await cliente.GetAsync("/api/meus-dados/minhas-turmas");
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.EnumerateArray().Select(e => e.Clone()).ToList();
        }
    }
}
