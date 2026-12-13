namespace KoinoniaHub.API.Aplicacao.DTOs.Respostas
{
    // RF3 / RNFs 3.4 a 3.6: visão de gestão do Painel em uma única leitura. Só contagens e
    // percentuais: nenhum nome de aluno (os nomes ficam no Painel de Acompanhamento, RF36).
    // Os números por turma vêm dos mesmos cálculos dos relatórios (RF35, RF36, RF38), no
    // período e com os limiares informados aqui, que o front leva nos links.
    public class PainelGestaoRespostaDto
    {
        // Período dos indicadores, em dias civis da igreja (RNF 35.6).
        public DateOnly DataInicio { get; set; }
        public DateOnly DataFim { get; set; }

        public decimal LimiarAtencao { get; set; }
        public decimal LimiarCritico { get; set; }
        public int FaltasConsecutivasCritico { get; set; }

        // Visão rápida.
        public int TurmasAtivas { get; set; }

        // Pessoas distintas com matrícula ativa em turma ativa: quem está em duas turmas
        // conta uma vez.
        public int AlunosMatriculados { get; set; }

        // Pessoas distintas em atenção ou críticas em ao menos uma turma (RF36). Crítica se
        // for crítica em alguma turma.
        public int AlunosEmAtencao { get; set; }
        public int AlunosCriticos { get; set; }

        // Aulas Em aberto das turmas ativas, de qualquer data, e as pendentes de fechamento
        // (Em aberto com data anterior a hoje, RNF 35.6).
        public int AulasEmAberto { get; set; }
        public int AulasPendentesFechamento { get; set; }
        public List<AulaResumidaRespostaDto> AulasPendentes { get; set; } = new();

        // Último dia com aulas Consolidadas em turma ativa, até hoje (null se não houver).
        public PainelGestaoUltimoDiaDto? UltimoDia { get; set; }

        // Aulas Em aberto das turmas ativas em que o próprio usuário tem atribuição ativa
        // (gestão que também dá aula): atalho para a chamada.
        public List<PainelGestaoChamadaPendenteDto> ChamadasPendentes { get; set; } = new();

        public List<PainelGestaoTurmaDto> Turmas { get; set; } = new();
    }

    // Totais do Resumo do dia (RF38) da data: os mesmos números da tela do Resumo do dia.
    public class PainelGestaoUltimoDiaDto
    {
        public DateOnly Data { get; set; }
        public int Presentes { get; set; }
        public int Ausentes { get; set; }
        public int Visitantes { get; set; }

        // Turmas com aula ainda Em aberto nessa data.
        public int TurmasEmAberto { get; set; }
    }

    public class PainelGestaoChamadaPendenteDto
    {
        public int AulaId { get; set; }
        public DateTime Data { get; set; }
        public int DepartamentoId { get; set; }
        public string Departamento { get; set; } = string.Empty;
        public string Materia { get; set; } = string.Empty;
        public bool PendenteFechamento { get; set; }
    }

    public class PainelGestaoTurmaDto
    {
        public int DepartamentoId { get; set; }
        public string Nome { get; set; } = string.Empty;

        // Matrículas ativas hoje (mesmo total do Painel de Acompanhamento).
        public int Matriculas { get; set; }

        // Aulas Consolidadas no período e o percentual da Frequência da turma (RF35); null
        // quando não houve aula Consolidada (a tela mostra "—").
        public int AulasConsolidadas { get; set; }
        public decimal? Frequencia { get; set; }

        // Matrículas em atenção ou críticas (RF36) e, entre elas, as críticas.
        public int EmAtencao { get; set; }
        public int Criticos { get; set; }

        public int AulasEmAberto { get; set; }
        public int AulasPendentesFechamento { get; set; }
    }
}
