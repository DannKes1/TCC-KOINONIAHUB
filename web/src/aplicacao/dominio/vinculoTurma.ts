import type { MinhaTurmaVM } from "../servicos/meusDadosServico";

// RF3 / RF5 / RF6: vínculos da própria conta com cada turma. A API devolve em "vinculo" o
// vínculo que prevalece (a função da atribuição, ou "Aluno") e em "matriculado" se há
// matrícula ativa. Quem é aluno(a) e professor(a) ou auxiliar da mesma turma tem as duas
// coisas: abre a turma e também vê a própria frequência.
type Vinculo = Pick<MinhaTurmaVM, "vinculo" | "matriculado">;

export function ehVinculoAluno(t: Pick<MinhaTurmaVM, "vinculo">): boolean {
  return (t.vinculo || "").trim().toLowerCase() === "aluno";
}

// Minha frequência (RF6) existe para quem tem matrícula ativa na turma.
export function temMatricula(t: Vinculo): boolean {
  return Boolean(t.matriculado) || ehVinculoAluno(t);
}

// Segunda etiqueta "Aluno" ao lado da função da atribuição.
export function tambemAluno(t: Vinculo): boolean {
  return Boolean(t.matriculado) && !ehVinculoAluno(t);
}
