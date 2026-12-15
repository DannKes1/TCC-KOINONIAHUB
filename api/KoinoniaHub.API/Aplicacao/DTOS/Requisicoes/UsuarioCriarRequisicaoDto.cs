using System.ComponentModel.DataAnnotations;
using KoinoniaHub.API.Aplicacao.Regras;

namespace KoinoniaHub.API.Aplicacao.DTOs.Requisicoes
{
    public class UsuarioCriarRequisicaoDto
    {
        [Required(ErrorMessage = "O campo Pessoa é obrigatório.")]
        [Range(1, int.MaxValue, ErrorMessage = "Informe a pessoa.")]
        public int PessoaId { get; set; }

        // Se não informar, usa o e-mail da Pessoa.
        public string? Email { get; set; }


        [MinLength(6, ErrorMessage = "A senha deve ter no mínimo 6 caracteres.")]
        [RegularExpression(SenhaSemEspacoNasPontas.Padrao, ErrorMessage = SenhaSemEspacoNasPontas.Mensagem)]
        public string? Senha { get; set; }


        public string Perfil { get; set; } = "Usuario";
    }
}
