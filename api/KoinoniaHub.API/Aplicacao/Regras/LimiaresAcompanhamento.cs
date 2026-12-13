namespace KoinoniaHub.API.Aplicacao.Regras
{
    // RF36: limiares padrão do Painel de Acompanhamento. A rota do acompanhamento os usa
    // como padrão dos parâmetros, e o Painel da gestão (RF3, RNF 3.5) usa os mesmos, sem
    // ajuste na tela, para o número do Painel bater com o relatório aberto pelo link.
    public static class LimiaresAcompanhamento
    {
        public const decimal Atencao = 75m;
        public const decimal Critico = 50m;
        public const int FaltasConsecutivasCritico = 3;

        // Janela dos indicadores do Painel (RF3), a mesma da Minha frequência (RF6).
        public const int JanelaPainelDias = 90;
    }
}
