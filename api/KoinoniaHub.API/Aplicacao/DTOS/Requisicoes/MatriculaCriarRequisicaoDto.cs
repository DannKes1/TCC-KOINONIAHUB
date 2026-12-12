using System.ComponentModel.DataAnnotations;

namespace KoinoniaHub.API.Aplicacao.DTOs.Requisicoes
{
    public class MatriculaCriarRequisicaoDto
    {
        [Required(ErrorMessage = "O campo Pessoa é obrigatório.")]
        [Range(1, int.MaxValue, ErrorMessage = "Informe o aluno.")]
        public int PessoaId { get; set; }

        [StringLength(500, ErrorMessage = "O campo Observação deve ter no máximo 500 caracteres.")]
        public string? Observacao { get; set; }

        // RF27 / RNFs 27.4 e 27.5: dia civil (aaaa-mm-dd) a partir do qual o aluno entra na
        // chamada. Opcional e só para os perfis administrativos; sem ele, vale o registro.
        public DateOnly? DataEntrada { get; set; }
    }
}