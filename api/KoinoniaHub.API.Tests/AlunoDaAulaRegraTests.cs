using KoinoniaHub.API.Aplicacao.Regras;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using Microsoft.Extensions.Configuration;

namespace KoinoniaHub.API.Tests
{
    // Regra única de aluno da aula (AlunoDaAula) sem banco: a forma de consulta (NoDia, que
    // vira SQL) e a forma em memória (Era, usada na edição da data da aula) dão o mesmo
    // resultado, inclusive nas bordas do dia da igreja (America/Porto_Velho, UTC−4), onde o
    // dia local e o dia UTC são diferentes. DaAula compõe NoDia com o registro na aula Em
    // aberto e fica só com o registro na Consolidada; UmRegistroPorPessoa deixa um registro
    // por pessoa em cada aula.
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
        [Theory]
        [InlineData(SituacaoAula.EmAberto, "matriculado no dia, sem registro", true)]
        [InlineData(SituacaoAula.EmAberto, "matriculado depois, com registro", true)]
        [InlineData(SituacaoAula.EmAberto, "matriculado depois, sem registro", false)]
        [InlineData(SituacaoAula.Consolidada, "matriculado no dia, sem registro", false)]
        [InlineData(SituacaoAula.Consolidada, "matriculado depois, com registro", true)]
        [InlineData(SituacaoAula.Consolidada, "matriculado no dia, com registro", true)]
        public void DaAula_EmAbertoPelaDataOuRegistro_ConsolidadaSoPeloRegistro(string situacao, string caso, bool esperado)
        {
            const int aulaId = 70;
            var aula = new Aula { Id = aulaId, Data = Local(0, 0), Situacao = situacao };
            var entrada = caso.StartsWith("matriculado no dia") ? Local(0, 15) : Local(3, 10);
            var matricula = new AlunoDepartamento { Id = 1, DataMatricula = entrada, Ativo = true };
            if (caso.EndsWith("com registro"))
                matricula.Presencas.Add(new Presenca { AulaId = aulaId, AlunoDepartamentoId = 1 });

            Assert.True(esperado == AlunoDaAula.DaAula(Relogio, aula).Compile()(matricula), caso);
        }

        [Fact]
        public void UmRegistroPorPessoa_DuasMatriculasNaMesmaAula_FicaADaMaisRecente()
        {
            var registros = new[]
            {
                new RegistroDaAula(70, MatriculaId: 1, PessoaId: 9, DataMatricula: Local(-30, 10), Presente: false),
                new RegistroDaAula(70, MatriculaId: 2, PessoaId: 9, DataMatricula: Local(0, 15), Presente: true),
                new RegistroDaAula(70, MatriculaId: 3, PessoaId: 8, DataMatricula: Local(-30, 10), Presente: false),
                new RegistroDaAula(71, MatriculaId: 1, PessoaId: 9, DataMatricula: Local(-30, 10), Presente: true)
            };

            var escolhidos = AlunoDaAula.UmRegistroPorPessoa(registros)
                .Select(r => (r.AulaId, r.MatriculaId)).OrderBy(x => x).ToList();

            Assert.Equal(new[] { (70, 2), (70, 3), (71, 1) }, escolhidos);
        }
    }
}
