namespace KoinoniaHub.API.Aplicacao.DTOs.Respostas
{
    public class AlunoDaClasseRespostaDto
    {
        public int MatriculaId { get; set; }
        public int PessoaId { get; set; }
        public string Nome { get; set; } = string.Empty;
        public string StatusPessoa { get; set; } = "Ativo";
        public bool MatriculaAtiva { get; set; }
        public DateTime DataMatricula { get; set; }

        // Aditivo (testes manuais das telas 4 e 5, 16/12/2026): data de saída da matrícula
        // inativa, para a aba Alunos mostrar "Saiu em". Nula na matrícula ativa.
        public DateTime? DataSaida { get; set; }
    }
}