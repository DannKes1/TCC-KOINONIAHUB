using System.Net;
using System.Text.Json;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // Regra de aluno da aula nas bordas do dia da igreja (America/Porto_Velho, UTC−4), pela
    // chamada da API: a consulta vai ao banco, então prova a tradução da regra, e não só a
    // forma em memória (AlunoDaAulaRegraTests). São os mesmos casos de borda daquele teste.
    public class AlunoDaAulaBordasNoBancoTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public AlunoDaAulaBordasNoBancoTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task Chamada_BordasDoDiaNoFusoDaIgreja_ConsultaNoBanco()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "bordas1");
            var relogio = _fabrica.Services.GetRequiredService<RelogioIgreja>();
            var dia = relogio.HojeLocal().AddDays(-14);
            DateTime Local(int dias, int hora, int minuto = 0) => relogio.InicioDoDiaUtc(dia.AddDays(dias)).AddHours(hora).AddMinutes(minuto);

            using (var escopo = _fabrica.Services.CreateScope())
            {
                var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
                void Matricular(string nome, DateTime entrada, DateTime? saida) => db.Add(new AlunoDepartamento
                {
                    Pessoa = new Pessoa { Nome = nome, IgrejaId = cenario.IgrejaId },
                    DepartamentoId = cenario.TurmaId,
                    DataMatricula = entrada,
                    Ativo = saida is null,
                    DataSaida = saida
                });
                Matricular("Entrou as 23h do dia", Local(0, 23), null);          // 03h UTC do dia seguinte
                Matricular("Entrou a meia-noite seguinte", Local(1, 0), null);
                Matricular("Saiu as 21h da vespera", Local(-30, 10), Local(-1, 21)); // 01h UTC do dia
                Matricular("Saiu a 0h30 do dia", Local(-30, 10), Local(0, 0, 30));
                Matricular("Saiu as 23h do dia", Local(-30, 10), Local(0, 23));
                await db.SaveChangesAsync();
            }

            var aulaId = await cenario.CriarAulaEmAsync(_fabrica, relogio.InicioDoDiaUtc(dia), SituacaoAula.EmAberto, 0);
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);
            var resposta = await professor.GetAsync($"/api/aulas/{aulaId}/chamada");
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            var nomes = json.RootElement.EnumerateArray().Select(i => i.GetProperty("nomeAluno").GetString()).ToList();

            Assert.Contains("Entrou as 23h do dia", nomes);
            Assert.DoesNotContain("Entrou a meia-noite seguinte", nomes);
            Assert.DoesNotContain("Saiu as 21h da vespera", nomes);
            Assert.Contains("Saiu a 0h30 do dia", nomes);
            Assert.Contains("Saiu as 23h do dia", nomes);
        }
    }
}
