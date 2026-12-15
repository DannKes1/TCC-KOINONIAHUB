namespace KoinoniaHub.API.Aplicacao.Regras
{
    // Senha com espaço no começo ou no fim é recusada com 400, em todos os pontos que gravam
    // senha: cadastro inicial, primeiro acesso e senha manual do novo usuário. Antes, o
    // primeiro acesso e o novo usuário gravavam a senha aparada, e o login confere a senha
    // como foi digitada: quem criava a senha com espaço no fim não conseguia entrar. Nada é
    // aparado em silêncio. Espaço no meio da senha continua valendo.
    public static class SenhaSemEspacoNasPontas
    {
        public const string Padrao = @"^\S(?:[\s\S]*\S)?$";
        public const string Mensagem = "A senha não pode começar nem terminar com espaço.";
    }
}
