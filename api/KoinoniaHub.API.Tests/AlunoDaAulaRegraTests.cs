using KoinoniaHub.API.Aplicacao.Regras;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using Microsoft.Extensions.Configuration;

namespace KoinoniaHub.API.Tests
{
    // Regra única de aluno da aula (AlunoDaAula) sem banco: a forma de consulta (NoDia, que
    // vira SQL) e a forma em memória (Era, usada nos relatórios e no salvar da chamada) dão o
    // mesmo resultado, inclusive nas bordas do dia da igreja (America/Porto_Velho, UTC−4),
    // onde o dia local e o dia UTC são diferentes.
    public class AlunoDaAulaRegraTests
    {
        private static readonly RelogioIgreja Relogio = new(
            new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?> { [RelogioIgreja.ChaveConfiguracao] = "America/Porto_Velho" })
                .Build(),
            TimeProvider.System);

        private static readonly DateOnly Dia = new(2026, 10, 18);

        // Instante UTC de uma hora local do dia D + n.
        private static DateTime Local(int dias, int hora) =>
            Relogio.InicioDoDiaUtc(Dia.AddDays(dias)).AddHours(hora);

        public static TheoryData<string, DateTime, DateTime?, bool, bool> Casos => new()
        {
            { "matriculado antes, ativo", Local(-30, 10), null, true, true },
            { "matriculado às 23h locais do dia (03h UTC do dia seguinte)", Local(0, 23), null, true, true },
            { "matriculado à meia-noite local do dia seguinte", Local(1, 0), null, true, false },
            { "saiu às 21h locais da véspera (01h UTC do dia)", Local(-30, 10), Local(-1, 21), false, false },
            { "saiu à meia-noite e meia local do dia", Local(-30, 10), Local(0, 0).AddMinutes(30), false, true },
            { "saiu às 23h locais do dia", Local(-30, 10), Local(0, 23), false, true },
            { "inativa sem data de saída", Local(-30, 10), null, false, false },
        };

        [Theory]
        [MemberData(nameof(Casos))]
        public void NoDiaEEra_DaoOMesmoResultadoNasBordasDoDia(string caso, DateTime entrada, DateTime? saida, bool ativo, bool esperado)
        {
            var matricula = new AlunoDepartamento { DataMatricula = entrada, DataSaida = saida, Ativo = ativo };

            var emMemoria = AlunoDaAula.Era(Relogio, entrada, saida, ativo, Dia);
            var naConsulta = AlunoDaAula.NoDia(Relogio, Dia).Compile()(matricula);

            Assert.True(esperado == emMemoria, $"Era: {caso}");
            Assert.True(esperado == naConsulta, $"NoDia: {caso}");
        }
    }
}
