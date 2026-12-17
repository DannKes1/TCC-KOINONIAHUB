// Texto exibido de cada perfil. O valor que vai e volta da API não muda ("Usuario", sem acento,
// como no back-end); só o rótulo na tela recebe o acento. Os demais perfis já se escrevem igual.
const ROTULOS: Record<string, string> = { Usuario: "Usuário" };

export function rotuloPerfil(perfil: string | null | undefined): string {
  const valor = String(perfil ?? "").trim();
  return ROTULOS[valor] ?? valor;
}

// Revisão de usabilidade (13/12/2026), R2-NU2: frase curta sob o campo Perfil, para quem
// cria a conta saber o que cada perfil faz. Tirada das regras da monografia (RNF 11.3,
// 13.1, 21.4, 34.3, 44.1; reabrir aula só Admin) e das guardas de rota.
const DESCRICOES: Record<string, string> = {
  Admin: "Acesso a todo o sistema, inclusive Usuários e dados da igreja. Só o Admin reabre uma aula Consolidada.",
  Pastor: "Gestão da EBD: pessoas, turmas, atribuições, aulas e relatórios de todas as turmas.",
  Superintendente: "Gestão da EBD: pessoas, turmas, atribuições, aulas e relatórios de todas as turmas.",
  Professor:
    "Faz a chamada e vê os relatórios das turmas em que tem atribuição ativa. Inclua a pessoa também na aba Atribuições da turma.",
  Usuario: "Vê só os próprios dados e a própria frequência.",
};

export function descricaoPerfil(perfil: string | null | undefined): string {
  return DESCRICOES[String(perfil ?? "").trim()] ?? "";
}
