// Testes manuais das telas 8 a 11 (16/12/2026): na consulta do Termo de Uso e Sigilo, o texto
// aparece em parágrafos e com a lista numerada em recuo pendente. O texto é o mesmo que o
// aceite protege pelo hash: aqui só se decide onde quebrar na tela. Nenhum caractere muda;
// as quebras de linha e as linhas em branco viram espaço entre linhas e entre blocos.

// No item, `numero` ("1. ", com o espaço) e `resto` são a linha partida em dois para o número
// ficar numa coluna própria; numero + resto é sempre igual a `texto`.
export type LinhaTermo = { texto: string; item: boolean; numero: string; resto: string };
// Bloco = linhas seguidas sem linha em branco no meio. `lista` quando todas as linhas são
// itens "N. " (a numeração é a do próprio texto, sem lista renumerada pela tela).
export type BlocoTermo = { linhas: LinhaTermo[]; lista: boolean };

const ITEM_NUMERADO = /^\d+\.\s/;

export function dividirTextoTermo(texto: string): BlocoTermo[] {
  const blocos: BlocoTermo[] = [];
  let atual: LinhaTermo[] = [];
  const fechar = () => {
    if (atual.length === 0) return;
    blocos.push({ linhas: atual, lista: atual.every((l) => l.item) });
    atual = [];
  };
  for (const linha of texto.split(/\r?\n/)) {
    if (linha.trim() === "") {
      fechar();
      continue;
    }
    const numero = ITEM_NUMERADO.exec(linha)?.[0] ?? "";
    atual.push({ texto: linha, item: numero !== "", numero, resto: linha.slice(numero.length) });
  }
  fechar();
  return blocos;
}
