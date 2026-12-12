// RF27 / RNF 27.7: data de entrada da matrícula. A data vai para a API como dia civil
// (aaaa-mm-dd), no calendário do navegador, como as demais datas da tela.

export const DATA_ENTRADA_MINIMA = new Date(2000, 0, 1);

/** Dia local de uma data como aaaa-mm-dd. */
export function diaIso(data: Date): string {
  const mm = String(data.getMonth() + 1).padStart(2, "0");
  const dd = String(data.getDate()).padStart(2, "0");
  return `${data.getFullYear()}-${mm}-${dd}`;
}

/** Dia local de um instante gravado (ISO), como aaaa-mm-dd; vazio se inválido. */
export function diaDoInstante(iso: string | null | undefined): string {
  if (!iso) return "";
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? "" : diaIso(data);
}

type AulaParaContar = { data: string; situacao: string };

/**
 * Aulas Em aberto que passam a incluir o aluno com a nova data de entrada: as de dia igual
 * ou posterior à nova data e anterior ao limite. O limite é a entrada atual (correção) ou
 * hoje (matrícula nova, que sem data já valeria a partir de hoje). Nova data igual ou
 * posterior ao limite: nenhuma aula passa a incluir o aluno.
 */
export function aulasEmAbertoIncluidas(
  aulas: readonly AulaParaContar[],
  novaEntrada: Date,
  limite: Date,
): number {
  const de = diaIso(novaEntrada);
  const ate = diaIso(limite);
  if (de >= ate) return 0;
  return aulas.filter((a) => {
    if (a.situacao !== "EmAberto") return false;
    const dia = diaDoInstante(a.data);
    return dia !== "" && dia >= de && dia < ate;
  }).length;
}

/** Texto do aviso do diálogo (RNF 27.7). */
export function textoAulasIncluidas(quantidade: number): string {
  if (quantidade === 0) return "Nenhuma aula Em aberto passa a incluir o aluno.";
  const aulas = quantidade === 1 ? "1 aula Em aberto passa" : `${quantidade} aulas Em aberto passam`;
  return `${aulas} a incluir o aluno. Aulas Consolidadas não mudam; para registrar o aluno nelas, o Administrador reabre a aula.`;
}
