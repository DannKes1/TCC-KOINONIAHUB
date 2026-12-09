namespace KoinoniaHub.API.Aplicacao.DTOs.Respostas
{
    public class MinhaTurmaRespostaDto
    {
        public int DepartamentoId { get; set; }
        public string Nome { get; set; } = string.Empty;
        public string Tipo { get; set; } = string.Empty;
        public bool Ativo { get; set; }

      
        // "Aluno" (matriculado) ou nome da função na atribuição (Professor/Auxiliar)
        public string Vinculo { get; set; } = string.Empty;

        // RF3 / RF5 / RF6: a pessoa tem matrícula ativa na turma. Com atribuição na mesma
        // turma, Vinculo traz a função e este campo diz que ela também é aluno(a), para a
        // tela mostrar os dois vínculos e a Minha frequência.
        public bool Matriculado { get; set; }

        // Professor(es) com atribuição ativa na turma
        public string? Responsavel { get; set; }
    }
}