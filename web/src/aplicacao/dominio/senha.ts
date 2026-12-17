// Senha com espaço no começo ou no fim é recusada, como na API (cadastro inicial, primeiro
// acesso e senha manual do novo usuário). A tela avisa antes de enviar e nunca apara a senha:
// o login confere a senha exatamente como foi digitada.
export const MENSAGEM_SENHA_ESPACO_NAS_PONTAS = "A senha não pode começar nem terminar com espaço.";

export function temEspacoNasPontas(senha: string) {
  return senha.length > 0 && senha !== senha.trim();
}
