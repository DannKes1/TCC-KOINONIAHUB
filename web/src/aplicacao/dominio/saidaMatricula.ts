// RF35 / RF37: a frequência da turma e o ranking de faltas incluem quem saiu da turma no
// período ou depois. A API marca essa matrícula com matriculaAtiva = false e a data de
// saída (instante UTC); a tela mostra o dia no calendário do navegador.
export type ItemComSaida = {
  matriculaAtiva?: boolean | null;
  dataSaida?: string | null;
};

// CSV da frequência e do ranking: a etiqueta da tela não vai para a exportação, então
// cada linha ganha o campo "saida" (vazio para matrícula ativa), exportado por uma coluna
// oculta "Saída".
export function comTextoSaida<T extends ItemComSaida>(itens: readonly T[]): (T & { saida: string })[] {
  return itens.map((item) => ({ ...item, saida: textoSaida(item) ?? "" }));
}

export function textoSaida(item: ItemComSaida): string | null {
  if (item.matriculaAtiva !== false) return null;
  const data = item.dataSaida ? new Date(item.dataSaida) : null;
  if (!data || Number.isNaN(data.getTime())) return "Saiu da turma";
  return `Saiu em ${data.toLocaleDateString("pt-BR")}`;
}
