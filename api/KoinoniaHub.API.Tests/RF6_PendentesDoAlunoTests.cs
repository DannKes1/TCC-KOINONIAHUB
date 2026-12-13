using System.Net;
using System.Text.Json;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // RF6 / CSU07 (Grupo 6c): na Minha frequência, as aulas pendentes de fechamento são só as
    // aulas em que o aluno está, pela regra única de aluno da aula (AlunoDaAula): matriculado no
    // dia da aula, ou com registro já gravado nela. Antes vinham todas as pendentes da turma, e o
    // Painel do aluno avisava de uma chamada aberta de antes da matrícula. A Frequência da turma
    // (RF35) continua com todas as pendentes da turma.
    public class RF6_PendentesDoAlunoTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF6_PendentesDoAlunoTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        private static string Periodo(int departamentoId) =>
            $"departamentoId={departamentoId}&dataInicio={DateTime.UtcNow.AddDays(-30):yyyy-MM-dd}&dataFim={DateTime.UtcNow.AddDays(10):yyyy-MM-dd}";

        // Meio do dia em UTC: o dia local da igreja (America/Porto_Velho) é o mesmo.
        private static DateTime DiasAtras(int dias, int hora = 15) =>
            DateTime.SpecifyKind(DateTime.UtcNow.Date.AddDays(-dias), DateTimeKind.Utc).AddHours(hora);

        private async Task<int> MatricularAsync(CenarioAula cenario, string nome, DateTime entrada)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            var matricula = new AlunoDepartamento
            {
                Pessoa = new Pessoa { Nome = nome, IgrejaId = cenario.IgrejaId },
                DepartamentoId = cenario.TurmaId,
                DataMatricula = entrada
            };
            db.Add(matricula);
            await db.SaveChangesAsync();
            return matricula.Id;
        }

        private static List<int> IdsPendentes(JsonElement raiz) =>
            raiz.GetProperty("aulasPendentes").EnumerateArray().Select(a => a.GetProperty("id").GetInt32()).OrderBy(i => i).ToList();

        [Fact]
        public async Task MinhaFrequencia_PendentesSoDasAulasEmQueOAlunoEsta_FrequenciaDaTurmaComTodas()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf6p");
            // Matriculado há 5 dias, às 15h UTC.
            var novato = await MatricularAsync(cenario, "Novato rf6p", DiasAtras(5));

            // Em aberto antes da matrícula e sem registro: não é aluno dessa aula.
            var antesDaMatricula = await cenario.CriarAulaEmAsync(_fabrica, DiasAtras(10), SituacaoAula.EmAberto, 0);
            // Em aberto antes da matrícula, mas com registro gravado: continua aluno da aula.
            var antesComRegistro = await cenario.CriarAulaEmAsync(_fabrica, DiasAtras(9), SituacaoAula.EmAberto, 0,
                (novato, true));
            // No dia da matrícula, mais cedo: a matrícula registrada até o dia conta.
            var noDiaDaEntrada = await cenario.CriarAulaEmAsync(_fabrica, DiasAtras(5, hora: 13), SituacaoAula.EmAberto, 0);
            // Depois da matrícula.
            var depois = await cenario.CriarAulaEmAsync(_fabrica, DiasAtras(2), SituacaoAula.EmAberto, 0);

            var email = await CenarioAula.CriarUsuarioDaMatriculaAsync(_fabrica, novato, "rf6p");
            var aluno = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, email);
            var resposta = await aluno.GetAsync($"/api/relatorios/ebd/minha-frequencia?{Periodo(cenario.TurmaId)}");

            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            Assert.Equal(
                new[] { antesComRegistro, noDiaDaEntrada, depois }.OrderBy(i => i).ToList(),
                IdsPendentes(json.RootElement));

            // O aluno com matrícula antiga vê as quatro; a turma também.
            var emailAntigo = await CenarioAula.CriarUsuarioDaMatriculaAsync(_fabrica, cenario.MatriculaAId, "rf6pa");
            var antigo = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, emailAntigo);
            using var jsonAntigo = JsonDocument.Parse(await (await antigo.GetAsync(
                $"/api/relatorios/ebd/minha-frequencia?{Periodo(cenario.TurmaId)}")).Content.ReadAsStringAsync());
            var todas = new[] { antesDaMatricula, antesComRegistro, noDiaDaEntrada, depois }.OrderBy(i => i).ToList();
            Assert.Equal(todas, IdsPendentes(jsonAntigo.RootElement));

            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);
            using var jsonTurma = JsonDocument.Parse(await (await admin.GetAsync(
                $"/api/relatorios/ebd/frequencia-turma?{Periodo(cenario.TurmaId)}")).Content.ReadAsStringAsync());
            Assert.Equal(todas, IdsPendentes(jsonTurma.RootElement));
        }
    }
}
