using System.Linq.Expressions;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;

namespace KoinoniaHub.API.Aplicacao.Regras
{
    // Regra única de "aluno da aula" (RF32, RF33, RNFs 32.6 e 33.3): é aluno da aula quem
    // estava matriculado na turma no dia da aula, isto é, matrícula registrada até esse dia e
    // sem saída anterior a ele. A saída no próprio dia da aula ainda conta. Os dias são do
    // calendário da igreja (RelogioIgreja); os instantes continuam em UTC no banco.
    //
    // A matrícula encerrada sempre tem DataSaida (inativar a matrícula ou a pessoa a grava, e
    // não há reativação: matricular de novo cria outra matrícula). Por defesa, matrícula
    // inativa sem DataSaida não é aluno de aula nenhuma.
    //
    // Usada pela lista e pelo salvar da chamada, pela consolidação, pela edição da data da
    // aula, pelos relatórios de frequência e ranking de faltas (RF35, RF37) e pela Minha
    // frequência (RF6). O acompanhamento (RF36) continua só com matrícula ativa.
    //
    // Quem já tem registro na aula também conta como aluno dela, mesmo fora da regra de datas
    // (registro gravado antes da regra, numa aula com data anterior à matrícula): na chamada
    // (DaAula, ComRegistro) a pessoa aparece, pode ser corrigida e entra na consolidação, e
    // nos relatórios a aula conta como dela. Nada some e as somas fecham.
    public static class AlunoDaAula
    {
        // Filtro para consulta (traduzido para SQL): matrículas que eram da aula no dia local.
        public static Expression<Func<AlunoDepartamento, bool>> NoDia(RelogioIgreja relogio, DateOnly dia) =>
            NoPeriodo(relogio, dia, dia);

        // Pré-filtro de relatório: matrículas que foram de alguma aula entre dois dias locais
        // (entrada até o fim do período e sem saída antes do início). Quem fica dentro dele é
        // conferido aula a aula com Era.
        public static Expression<Func<AlunoDepartamento, bool>> NoPeriodo(RelogioIgreja relogio, DateOnly inicio, DateOnly fim)
        {
            var inicioUtc = relogio.InicioDoDiaUtc(inicio);
            var fimUtc = relogio.FimDoDiaUtc(fim);
            return m =>
                m.DataMatricula <= fimUtc &&
                ((m.DataSaida == null && m.Ativo) || (m.DataSaida != null && m.DataSaida >= inicioUtc));
        }

        // A mesma regra em memória, para quem já carregou as matrículas (relatórios).
        public static bool Era(RelogioIgreja relogio, DateTime dataMatricula, DateTime? dataSaida, bool ativo, DateOnly dia)
        {
            if (relogio.DataLocal(dataMatricula) > dia) return false;
            if (dataSaida is null) return ativo;
            return relogio.DataLocal(dataSaida.Value) >= dia;
        }

        // Regra da chamada (lista, consolidação): matriculado no dia da aula ou com registro
        // nela. Mesmas condições de NoPeriodo, mais o registro.
        public static Expression<Func<AlunoDepartamento, bool>> DaAula(RelogioIgreja relogio, Aula aula)
        {
            var dia = DiaDa(relogio, aula);
            var inicioUtc = relogio.InicioDoDiaUtc(dia);
            var fimUtc = relogio.FimDoDiaUtc(dia);
            var aulaId = aula.Id;
            return m =>
                (m.DataMatricula <= fimUtc &&
                 ((m.DataSaida == null && m.Ativo) || (m.DataSaida != null && m.DataSaida >= inicioUtc))) ||
                m.Presencas.Any(p => p.AulaId == aulaId);
        }

        // Dia local da aula (o mesmo usado na pendência de fechamento, RNF 31.3).
        public static DateOnly DiaDa(RelogioIgreja relogio, Aula aula) => relogio.DataLocal(aula.Data);

        // Consolidação de aula sem nenhum aluno da aula e sem visitantes (RF33): nada a
        // consolidar; a aula que não aconteceu é Não realizada.
        public const string MensagemAulaSemAlunos =
            "Não há alunos matriculados na turma na data desta aula nem visitantes registrados. Marque a aula como Não realizada ou corrija a data.";

        // Chamada com item de quem não é aluno da aula (RF32): nada é gravado.
        public static string MensagemForaDaChamada(IReadOnlyList<string> nomes) =>
            nomes.Count == 1
                ? $"{nomes[0]} não estava matriculado(a) na turma na data da aula. Nada foi gravado."
                : $"{JuntarNomes(nomes)} não estavam matriculados na turma na data da aula. Nada foi gravado.";

        // Nova data da aula que deixaria fora quem já tem registro (RF45): a edição é recusada.
        public static string MensagemNovaDataDeixaForaRegistro(IReadOnlyList<string> nomes) =>
            nomes.Count == 1
                ? $"Na nova data, {nomes[0]} não estava matriculado(a) na turma, mas já tem registro nesta aula. Mantenha a data ou escolha outra."
                : $"Na nova data, {JuntarNomes(nomes)} não estavam matriculados na turma, mas já têm registro nesta aula. Mantenha a data ou escolha outra.";

        private static string JuntarNomes(IReadOnlyList<string> nomes) =>
            nomes.Count == 1 ? nomes[0] : $"{string.Join(", ", nomes.Take(nomes.Count - 1))} e {nomes[^1]}";
    }
}
