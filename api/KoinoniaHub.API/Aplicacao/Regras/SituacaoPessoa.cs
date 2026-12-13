namespace KoinoniaHub.API.Aplicacao.Regras
{
    // Grupo 6b: a situação da pessoa é "Ativo" ou "Inativo" (RF9). Antes o campo aceitava
    // qualquer texto, e o encerramento das matrículas e das atribuições só dispara com
    // "Inativo": outro valor deixava a pessoa fora da lista de ativas e com matrícula ativa.
    public static class SituacaoPessoa
    {
        public const string Ativo = "Ativo";
        public const string Inativo = "Inativo";

        public const string Padrao = "^(Ativo|Inativo)$";

        public const string Mensagem = "Informe a situação: Ativo ou Inativo.";
    }
}
