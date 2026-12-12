using System.ComponentModel.DataAnnotations;

namespace KoinoniaHub.API.Aplicacao.DTOs.Requisicoes
{
    // RF27 / CSU12 FA3 (RNFs 27.4 a 27.6): correção da data de entrada de uma matrícula
    // ativa, só pelos perfis administrativos. Dia civil (aaaa-mm-dd) no fuso da igreja.
    public class MatriculaDataEntradaRequisicaoDto
    {
        [Required(ErrorMessage = "Informe a data de entrada.")]
        public DateOnly? DataEntrada { get; set; }
    }
}
