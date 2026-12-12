using System.Linq.Expressions;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using Microsoft.EntityFrameworkCore;

namespace KoinoniaHub.API.Aplicacao.Regras
{
    // Regra única de "aluno da aula" (RF32, RF33, RNFs 32.6 e 33.3).
    //
    // - Aula Em aberto: é aluno da aula quem estava matriculado na turma no dia da aula
    //   (matrícula registrada até esse dia e sem saída anterior a ele; a saída no próprio dia
    //   ainda conta) e quem já tem registro nela (registro gravado antes desta regra, numa
    //   aula com data anterior à matrícula). Os dias são do calendário da igreja
    //   (RelogioIgreja); os instantes continuam em UTC no banco.
    // - Aula Consolidada: só quem tem registro nela. A consolidação exigiu o registro de todos
    //   os alunos da aula; quem foi matriculado depois, mesmo no mesmo dia, não entra nela,
    //   nem na chamada em modo leitura, nem nos relatórios (que só contam aulas Consolidadas).
    // - Uma matrícula por pessoa em cada aula (rematrícula no mesmo dia da saída): vale a que
    //   tem registro na aula; sem registro em nenhuma, a mais recente. "Mais recente" é a de
    //   maior id (a criada por último): a data de entrada pode ser corrigida (RF27) e deixa
    //   de refletir a ordem de criação.
    //
    // A matrícula encerrada sempre tem DataSaida (inativar a matrícula ou a pessoa a grava, e
    // não há reativação: matricular de novo cria outra matrícula). Por defesa, matrícula
    // inativa sem DataSaida não é aluno de aula nenhuma pela data.
    //
    // A lista da aula (ListarAsync) é a mesma na chamada, no salvar e na consolidação. A edição
    // da data usa Era. Os relatórios de frequência (RF35), ranking de faltas (RF37), Minha
    // frequência (RF6) e Resumo do dia (RF38) contam os registros, um por pessoa em cada aula
    // (UmRegistroPorPessoa). O acompanhamento (RF36) continua só com matrícula ativa.
    public static class AlunoDaAula
    {
        // Filtro para consulta (traduzido para SQL): matrículas que eram da turma no dia local.
        public static Expression<Func<AlunoDepartamento, bool>> NoDia(RelogioIgreja relogio, DateOnly dia)
        {
            var inicioUtc = relogio.InicioDoDiaUtc(dia);
            var fimUtc = relogio.FimDoDiaUtc(dia);
            return m =>
                m.DataMatricula <= fimUtc &&
                ((m.DataSaida == null && m.Ativo) || (m.DataSaida != null && m.DataSaida >= inicioUtc));
        }

        // A mesma regra de NoDia em memória, para quem já carregou as matrículas.
        public static bool Era(RelogioIgreja relogio, DateTime dataMatricula, DateTime? dataSaida, bool ativo, DateOnly dia)
        {
            if (relogio.DataLocal(dataMatricula) > dia) return false;
            if (dataSaida is null) return ativo;
            return relogio.DataLocal(dataSaida.Value) >= dia;
        }

        // Filtro para consulta: matrículas com registro na aula.
        public static Expression<Func<AlunoDepartamento, bool>> ComRegistroNa(int aulaId) =>
            m => m.Presencas.Any(p => p.AulaId == aulaId);

        // Candidatas a aluno da aula, antes da escolha de uma matrícula por pessoa: na aula
        // Consolidada, quem tem registro; nas demais, NoDia ou com registro.
        public static Expression<Func<AlunoDepartamento, bool>> DaAula(RelogioIgreja relogio, Aula aula) =>
            aula.Situacao == SituacaoAula.Consolidada
                ? ComRegistroNa(aula.Id)
                : Ou(NoDia(relogio, DiaDa(relogio, aula)), ComRegistroNa(aula.Id));

        // Dia local da aula (o mesmo usado na pendência de fechamento, RNF 31.3).
        public static DateOnly DiaDa(RelogioIgreja relogio, Aula aula) => relogio.DataLocal(aula.Data);

        // Alunos da aula, uma matrícula por pessoa, em ordem de nome. A aula vem com a
        // matéria carregada (AulaRepositorio.ObterPorIdAsync).
        public static async Task<List<MatriculaDaAula>> ListarAsync(
            IQueryable<AlunoDepartamento> matriculas, int igrejaId, RelogioIgreja relogio, Aula aula)
        {
            var aulaId = aula.Id;
            var departamentoId = aula.Materia.DepartamentoId;
            var candidatas = await matriculas
                .AsNoTracking()
                .Where(m =>
                    m.DepartamentoId == departamentoId &&
                    m.Departamento.IgrejaId == igrejaId &&
                    m.Pessoa.IgrejaId == igrejaId)
                .Where(DaAula(relogio, aula))
                .Select(m => new MatriculaDaAula(
                    m.Id,
                    m.PessoaId,
                    m.Pessoa.Nome,
                    m.DataMatricula,
                    m.Presencas.Any(p => p.AulaId == aulaId)))
                .ToListAsync();

            return candidatas
                .GroupBy(m => m.PessoaId)
                .Select(g => g
                    .OrderByDescending(m => m.TemRegistro)
                    .ThenByDescending(m => m.MatriculaId)
                    .First())
                .OrderBy(m => m.NomeAluno)
                .ThenBy(m => m.MatriculaId)
                .ToList();
        }

        // Relatórios: um registro por pessoa em cada aula. Só uma rematrícula no mesmo dia da
        // saída deixa duas matrículas da mesma pessoa com registro na mesma aula (dados
        // gravados antes desta regra); vale o da matrícula mais recente.
        public static List<RegistroDaAula> UmRegistroPorPessoa(IEnumerable<RegistroDaAula> registros) =>
            registros
                .GroupBy(r => (r.AulaId, r.PessoaId))
                .Select(g => g
                    .OrderByDescending(r => r.MatriculaId)
                    .First())
                .ToList();

        // Consolidação de aula sem nenhum aluno da aula e sem visitantes (RF33): nada a
        // consolidar; a aula que não aconteceu é Não realizada.
        public const string MensagemAulaSemAlunos =
            "Não há alunos matriculados na turma na data desta aula nem visitantes registrados. Marque a aula como Não realizada ou corrija a data.";

        // Chamada com item de quem não é aluno da aula (RF32): nada é gravado.
        public static string MensagemForaDaChamada(IReadOnlyList<string> nomes) =>
            nomes.Count == 1
                ? $"{nomes[0]} não estava matriculado(a) na turma na data da aula. Nada foi gravado."
                : $"{JuntarNomes(nomes)} não estavam matriculados na turma na data da aula. Nada foi gravado.";

        // Chamada com a matrícula de quem já está na aula por outra matrícula (rematrícula no
        // mesmo dia da saída, com a lista desatualizada): nada é gravado.
        public static string MensagemOutraMatricula(IReadOnlyList<string> nomes) =>
            nomes.Count == 1
                ? $"{nomes[0]} está nesta aula por outra matrícula (foi matriculado(a) de novo na turma). Nada foi gravado."
                : $"{JuntarNomes(nomes)} estão nesta aula por outra matrícula (foram matriculados de novo na turma). Nada foi gravado.";

        // Nova data da aula que deixaria fora quem já tem registro (RF45): a edição é recusada.
        public static string MensagemNovaDataDeixaForaRegistro(IReadOnlyList<string> nomes) =>
            nomes.Count == 1
                ? $"Na nova data, {nomes[0]} não estava matriculado(a) na turma, mas já tem registro nesta aula. Mantenha a data ou escolha outra."
                : $"Na nova data, {JuntarNomes(nomes)} não estavam matriculados na turma, mas já têm registro nesta aula. Mantenha a data ou escolha outra.";

        private static string JuntarNomes(IReadOnlyList<string> nomes) =>
            nomes.Count == 1 ? nomes[0] : $"{string.Join(", ", nomes.Take(nomes.Count - 1))} e {nomes[^1]}";

        // "a || b" com um parâmetro só, para o EF traduzir as duas condições numa consulta.
        private static Expression<Func<T, bool>> Ou<T>(Expression<Func<T, bool>> a, Expression<Func<T, bool>> b)
        {
            var parametro = a.Parameters[0];
            var corpoB = new TrocaParametro(b.Parameters[0], parametro).Visit(b.Body);
            return Expression.Lambda<Func<T, bool>>(Expression.OrElse(a.Body, corpoB), parametro);
        }

        private sealed class TrocaParametro(ParameterExpression de, ParameterExpression para) : ExpressionVisitor
        {
            protected override Expression VisitParameter(ParameterExpression node) =>
                node == de ? para : base.VisitParameter(node);
        }
    }

    // Matrícula na lista da aula (chamada, salvar, consolidação).
    public sealed record MatriculaDaAula(int MatriculaId, int PessoaId, string NomeAluno, DateTime DataMatricula, bool TemRegistro);

    // Registro de presença com o que os relatórios precisam para escolher um por pessoa.
    public sealed record RegistroDaAula(int AulaId, int MatriculaId, int PessoaId, DateTime DataMatricula, bool Presente);
}
