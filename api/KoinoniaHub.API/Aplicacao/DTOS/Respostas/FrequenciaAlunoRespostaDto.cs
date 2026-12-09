namespace KoinoniaHub.API.Aplicacao.DTOs.Respostas
{
    public class FrequenciaAlunoRespostaDto
    {
        public int MatriculaId { get; set; }
        public int PessoaId { get; set; }
        public string NomeAluno { get; set; } = string.Empty;

        // RF35 / RF37: o relatório inclui quem saiu da turma no período ou depois; para
        // essa matrícula, MatriculaAtiva é false e DataSaida traz a data da saída.
        public bool MatriculaAtiva { get; set; } = true;
        public DateTime? DataSaida { get; set; }

        public int TotalAulas { get; set; }
        public int Presentes { get; set; }
        public int AusentesMarcados { get; set; }
        public int NaoRegistrado { get; set; }

      
        /// Faltas efetivas: apenas as ausências marcadas em chamada. Aulas sem
        /// registro ficam em <see cref="NaoRegistrado"/> e não contam como falta.
       
        public int FaltasTotais => AusentesMarcados;

        public decimal PercentualPresenca { get; set; }
    }
}