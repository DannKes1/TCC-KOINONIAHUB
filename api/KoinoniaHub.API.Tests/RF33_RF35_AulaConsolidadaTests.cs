using System.Net;
using System.Text.Json;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // Aula Consolidada e relatórios (RF33, RF35, RF6, RF38; RNF 33.3). Numa aula Consolidada é
    // aluno da aula só quem tem registro nela: a matrícula feita no mesmo dia, depois da
    // consolidação, não entra na aula, nem na chamada em modo leitura, nem nos relatórios. A
    // frequência da turma inclui quem tem registro em aula do período, mesmo com matrícula
    // posterior ao fim do período, e dá os mesmos números que a Minha frequência e o Resumo do
    // dia para o mesmo dia.
    public class RF33_RF35_AulaConsolidadaTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF33_RF35_AulaConsolidadaTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task MatriculaNoMesmoDiaDepoisDaConsolidacao_NaoEntraNaAulaNemNosRelatorios()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf33cons1");
            var relogio = _fabrica.Services.GetRequiredService<RelogioIgreja>();
            var dia = relogio.HojeLocal().AddDays(-7);
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);

            var aulaId = await cenario.CriarAulaEmAsync(_fabrica, relogio.InicioDoDiaUtc(dia), SituacaoAula.EmAberto, 0,
                (cenario.MatriculaAId, true), (cenario.MatriculaBId, false));
            Assert.Equal(HttpStatusCode.NoContent, (await professor.PatchAsync($"/api/aulas/{aulaId}/consolidar", null)).StatusCode);

            // Matrícula no mesmo dia da aula, depois da consolidação (15h locais).
            var novaId = await MatricularAsync(cenario, "Entrou No Dia rf33cons1", relogio.InicioDoDiaUtc(dia).AddHours(15));

            // Chamada em modo leitura: só quem tem registro.
            Assert.Equal(new[] { cenario.NomeAlunoA, cenario.NomeAlunoB }.OrderBy(n => n), await NomesDaChamadaAsync(professor, aulaId));

            // Frequência do dia: a aula continua com 2 alunos; o aluno novo aparece sem aulas.
            var frequencia = await LerAsync(admin, $"/api/relatorios/ebd/frequencia-turma?departamentoId={cenario.TurmaId}&dataInicio={dia:yyyy-MM-dd}&dataFim={dia:yyyy-MM-dd}");
            var aula = Assert.Single(frequencia.GetProperty("aulas").EnumerateArray());
            Assert.Equal(2, aula.GetProperty("totalAlunos").GetInt32());
            Assert.Equal(0, aula.GetProperty("naoRegistrado").GetInt32());
            var novo = frequencia.GetProperty("alunos").EnumerateArray().Single(a => a.GetProperty("matriculaId").GetInt32() == novaId);
            Assert.Equal(0, novo.GetProperty("totalAulas").GetInt32());
            Assert.Equal(0, novo.GetProperty("naoRegistrado").GetInt32());
            Assert.Equal(0, frequencia.GetProperty("totalNaoRegistrado").GetInt32());

            // Minha frequência do aluno novo: nenhuma aula.
            var email = await CenarioAula.CriarUsuarioDaMatriculaAsync(_fabrica, novaId, "rf33cons1");
            var aluno = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, email);
            var minha = await LerAsync(aluno, $"/api/relatorios/ebd/minha-frequencia?departamentoId={cenario.TurmaId}&dataInicio={dia:yyyy-MM-dd}&dataFim={dia:yyyy-MM-dd}");
            Assert.Equal(0, minha.GetProperty("totalAulas").GetInt32());

            // Reaberta, a aula volta a Em aberto e segue a regra da data: o aluno do dia entra
            // e a nova consolidação exige o registro dele.
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PatchAsync($"/api/aulas/{aulaId}/reabrir", null)).StatusCode);
            Assert.Contains("Entrou No Dia rf33cons1", await NomesDaChamadaAsync(professor, aulaId));
            var incompleta = await professor.PatchAsync($"/api/aulas/{aulaId}/consolidar", null);
            Assert.Equal(HttpStatusCode.BadRequest, incompleta.StatusCode);
            using var json = JsonDocument.Parse(await incompleta.Content.ReadAsStringAsync());
            var faltando = Assert.Single(json.RootElement.GetProperty("alunosSemRegistro").EnumerateArray());
            Assert.Equal(novaId, faltando.GetProperty("alunoDepartamentoId").GetInt32());
        }

        [Fact]
        public async Task FrequenciaTurma_RegistroDeMatriculaPosteriorAoPeriodo_EntraEBateComResumoEMinhaFrequencia()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf35cons2");
            var relogio = _fabrica.Services.GetRequiredService<RelogioIgreja>();
            var dia = relogio.HojeLocal().AddDays(-10);
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);

            // Matrícula registrada 5 dias depois da aula, com registro nela (gravado antes da
            // regra de aluno da aula): o período do relatório termina antes da matrícula.
            var posteriorId = await MatricularAsync(cenario, "Matricula Posterior rf35cons2", relogio.InicioDoDiaUtc(dia.AddDays(5)).AddHours(10));
            await cenario.CriarAulaEmAsync(_fabrica, relogio.InicioDoDiaUtc(dia), SituacaoAula.Consolidada, 0,
                (cenario.MatriculaAId, true), (cenario.MatriculaBId, false), (posteriorId, true));

            var periodo = $"departamentoId={cenario.TurmaId}&dataInicio={dia:yyyy-MM-dd}&dataFim={dia:yyyy-MM-dd}";
            var frequencia = await LerAsync(admin, $"/api/relatorios/ebd/frequencia-turma?{periodo}");
            var resumo = await LerAsync(admin, $"/api/relatorios/ebd/resumo-dia?data={dia:yyyy-MM-dd}");
            var turmaNoResumo = resumo.GetProperty("turmas").EnumerateArray().Single(t => t.GetProperty("departamentoId").GetInt32() == cenario.TurmaId);

            // Frequência: a matrícula posterior entra, com a aula dela.
            var posterior = frequencia.GetProperty("alunos").EnumerateArray().Single(a => a.GetProperty("matriculaId").GetInt32() == posteriorId);
            Assert.Equal(1, posterior.GetProperty("totalAulas").GetInt32());
            Assert.Equal(1, posterior.GetProperty("presentes").GetInt32());
            var aula = Assert.Single(frequencia.GetProperty("aulas").EnumerateArray());
            Assert.Equal(3, aula.GetProperty("totalAlunos").GetInt32());

            // Mesmos números no Resumo do dia.
            Assert.Equal(2, frequencia.GetProperty("totalPresentes").GetInt32());
            Assert.Equal(1, frequencia.GetProperty("totalAusentesMarcados").GetInt32());
            Assert.Equal(frequencia.GetProperty("totalPresentes").GetInt32(), turmaNoResumo.GetProperty("presentes").GetInt32());
            Assert.Equal(frequencia.GetProperty("totalAusentesMarcados").GetInt32(), turmaNoResumo.GetProperty("ausentes").GetInt32());

            // E na Minha frequência de cada um.
            foreach (var (matriculaId, sufixo) in new[] { (posteriorId, "rf35cons2p"), (cenario.MatriculaBId, "rf35cons2b") })
            {
                var linha = frequencia.GetProperty("alunos").EnumerateArray().Single(a => a.GetProperty("matriculaId").GetInt32() == matriculaId);
                var email = await CenarioAula.CriarUsuarioDaMatriculaAsync(_fabrica, matriculaId, sufixo);
                var cliente = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, email);
                var minha = await LerAsync(cliente, $"/api/relatorios/ebd/minha-frequencia?{periodo}");
                Assert.Equal(linha.GetProperty("totalAulas").GetInt32(), minha.GetProperty("totalAulas").GetInt32());
                Assert.Equal(linha.GetProperty("presentes").GetInt32(), minha.GetProperty("presentes").GetInt32());
                Assert.Equal(linha.GetProperty("ausentesMarcados").GetInt32(), minha.GetProperty("ausentesMarcados").GetInt32());
            }
        }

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

        private static async Task<JsonElement> LerAsync(HttpClient cliente, string rota)
        {
            var resposta = await cliente.GetAsync(rota);
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.Clone();
        }

        private static async Task<string[]> NomesDaChamadaAsync(HttpClient cliente, int aulaId)
        {
            var resposta = await cliente.GetAsync($"/api/aulas/{aulaId}/chamada");
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.EnumerateArray()
                .Select(i => i.GetProperty("nomeAluno").GetString()!)
                .OrderBy(n => n)
                .ToArray();
        }
    }
}
