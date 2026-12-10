using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // Rematrícula no mesmo dia da saída (RF32, RF33, RF35, RF38). A saída no dia da aula ainda
    // conta e a entrada no dia também, então a pessoa teria duas matrículas na aula daquele
    // dia. Ela aparece uma vez só: pela matrícula que já tem registro na aula ou, sem registro
    // em nenhuma, pela mais recente. Nos relatórios, um registro por pessoa em cada aula.
    public class RF32_RematriculaNoMesmoDiaTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF32_RematriculaNoMesmoDiaTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task SemRegistro_ChamadaListaAPessoaUmaVezPelaMatriculaMaisRecente()
        {
            var t = await PrepararAsync("rf32rem1");
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, t.Aula, SituacaoAula.EmAberto, 0);

            var chamada = await LerChamadaAsync(t.Professor, aulaId);
            var linha = Assert.Single(chamada, i => i.GetProperty("pessoaId").GetInt32() == t.PessoaId);
            Assert.Equal(t.MatriculaNovaId, linha.GetProperty("alunoDepartamentoId").GetInt32());

            // Lista desatualizada, com a matrícula antiga: recusada, nada gravado.
            var antiga = await t.Professor.PostAsJsonAsync($"/api/aulas/{aulaId}/presencas", new
            {
                QuantidadeVisitantes = 4,
                Itens = new[] { new { AlunoDepartamentoId = t.MatriculaAntigaId, Presente = true } }
            });
            Assert.Equal(HttpStatusCode.BadRequest, antiga.StatusCode);
            Assert.Contains("por outra matrícula", await antiga.Content.ReadAsStringAsync());
            Assert.Empty(await CenarioAula.LerPresencasAsync(_fabrica, aulaId));
            Assert.Equal(0, (await CenarioAula.LerAulaAsync(_fabrica, aulaId)).QuantidadeVisitantes);

            // Com a matrícula nova, salva; a consolidação não exige a antiga.
            var salvar = await t.Professor.PostAsJsonAsync($"/api/aulas/{aulaId}/presencas", new
            {
                Itens = new[]
                {
                    new { AlunoDepartamentoId = t.Cenario.MatriculaAId, Presente = true },
                    new { AlunoDepartamentoId = t.Cenario.MatriculaBId, Presente = false },
                    new { AlunoDepartamentoId = t.MatriculaNovaId, Presente = true }
                }
            });
            Assert.Equal(HttpStatusCode.OK, salvar.StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await t.Professor.PatchAsync($"/api/aulas/{aulaId}/consolidar", null)).StatusCode);
        }

        [Fact]
        public async Task MatriculaAntigaComRegistro_ChamadaMantemARegistradaEConsolidaSemANova()
        {
            // A chamada foi salva antes da saída (com a matrícula antiga) e a pessoa foi
            // matriculada de novo no mesmo dia: vale a matrícula com registro.
            var t = await PrepararAsync("rf32rem2");
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, t.Aula, SituacaoAula.EmAberto, 0,
                (t.Cenario.MatriculaAId, true), (t.Cenario.MatriculaBId, true), (t.MatriculaAntigaId, true));

            var chamada = await LerChamadaAsync(t.Professor, aulaId);
            var linha = Assert.Single(chamada, i => i.GetProperty("pessoaId").GetInt32() == t.PessoaId);
            Assert.Equal(t.MatriculaAntigaId, linha.GetProperty("alunoDepartamentoId").GetInt32());
            Assert.True(linha.GetProperty("registrado").GetBoolean());
            Assert.True(linha.GetProperty("presente").GetBoolean());

            Assert.Equal(HttpStatusCode.NoContent, (await t.Professor.PatchAsync($"/api/aulas/{aulaId}/consolidar", null)).StatusCode);
        }

        [Fact]
        public async Task DuasMatriculasComRegistro_RelatoriosEChamadaContamAPessoaUmaVez()
        {
            // Registros nas duas matrículas da mesma pessoa na mesma aula (gravados antes da
            // regra): vale o da matrícula mais recente, nos relatórios e na chamada.
            var t = await PrepararAsync("rf32rem3");
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, t.Aula, SituacaoAula.Consolidada, 0,
                (t.Cenario.MatriculaAId, true), (t.Cenario.MatriculaBId, false),
                (t.MatriculaAntigaId, false), (t.MatriculaNovaId, true));

            var chamada = await LerChamadaAsync(t.Professor, aulaId);
            var linha = Assert.Single(chamada, i => i.GetProperty("pessoaId").GetInt32() == t.PessoaId);
            Assert.Equal(t.MatriculaNovaId, linha.GetProperty("alunoDepartamentoId").GetInt32());

            var periodo = $"departamentoId={t.Cenario.TurmaId}&dataInicio={t.Dia:yyyy-MM-dd}&dataFim={t.Dia:yyyy-MM-dd}";
            var frequencia = await LerAsync(t.Admin, $"/api/relatorios/ebd/frequencia-turma?{periodo}");
            var aula = Assert.Single(frequencia.GetProperty("aulas").EnumerateArray());
            Assert.Equal(3, aula.GetProperty("totalAlunos").GetInt32());
            Assert.Equal(2, aula.GetProperty("presentes").GetInt32());
            Assert.Equal(1, aula.GetProperty("ausentesMarcados").GetInt32());

            var alunos = frequencia.GetProperty("alunos").EnumerateArray().ToList();
            Assert.DoesNotContain(alunos, a => a.GetProperty("matriculaId").GetInt32() == t.MatriculaAntigaId);
            var nova = alunos.Single(a => a.GetProperty("matriculaId").GetInt32() == t.MatriculaNovaId);
            Assert.Equal(1, nova.GetProperty("totalAulas").GetInt32());
            Assert.Equal(1, nova.GetProperty("presentes").GetInt32());

            var resumo = await LerAsync(t.Admin, $"/api/relatorios/ebd/resumo-dia?data={t.Dia:yyyy-MM-dd}");
            var turma = resumo.GetProperty("turmas").EnumerateArray().Single(x => x.GetProperty("departamentoId").GetInt32() == t.Cenario.TurmaId);
            Assert.Equal(2, turma.GetProperty("presentes").GetInt32());
            Assert.Equal(1, turma.GetProperty("ausentes").GetInt32());

            var email = await CenarioAula.CriarUsuarioDaMatriculaAsync(_fabrica, t.MatriculaNovaId, "rf32rem3");
            var pessoa = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, email);
            var minha = await LerAsync(pessoa, $"/api/relatorios/ebd/minha-frequencia?{periodo}");
            Assert.Equal(1, minha.GetProperty("totalAulas").GetInt32());
            Assert.Equal(1, minha.GetProperty("presentes").GetInt32());
        }

        // Turma do CenarioAula (A e B desde 2020) e uma pessoa que saiu da turma às 14h locais
        // do dia da aula (7 dias atrás) e foi matriculada de novo às 15h do mesmo dia.
        private async Task<Turma> PrepararAsync(string sufixo)
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, sufixo);
            var relogio = _fabrica.Services.GetRequiredService<RelogioIgreja>();
            var dia = relogio.HojeLocal().AddDays(-7);
            var inicioDoDia = relogio.InicioDoDiaUtc(dia);

            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();

            var pessoa = new Pessoa { Nome = $"Rematriculado {sufixo}", IgrejaId = cenario.IgrejaId };
            var antiga = new AlunoDepartamento
            {
                Pessoa = pessoa,
                DepartamentoId = cenario.TurmaId,
                DataMatricula = CenarioAula.EntradaDosAlunos,
                Ativo = false,
                DataSaida = inicioDoDia.AddHours(14)
            };
            var nova = new AlunoDepartamento
            {
                Pessoa = pessoa,
                DepartamentoId = cenario.TurmaId,
                DataMatricula = inicioDoDia.AddHours(15)
            };
            db.AddRange(antiga, nova);
            await db.SaveChangesAsync();

            return new Turma(
                cenario,
                dia,
                inicioDoDia,
                await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin),
                await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor),
                pessoa.Id,
                antiga.Id,
                nova.Id);
        }

        private static async Task<List<JsonElement>> LerChamadaAsync(HttpClient cliente, int aulaId)
        {
            var resposta = await cliente.GetAsync($"/api/aulas/{aulaId}/chamada");
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.EnumerateArray().Select(e => e.Clone()).ToList();
        }

        private static async Task<JsonElement> LerAsync(HttpClient cliente, string rota)
        {
            var resposta = await cliente.GetAsync(rota);
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.Clone();
        }

        private sealed record Turma(
            CenarioAula Cenario,
            DateOnly Dia,
            DateTime Aula,
            HttpClient Admin,
            HttpClient Professor,
            int PessoaId,
            int MatriculaAntigaId,
            int MatriculaNovaId);
    }
}
