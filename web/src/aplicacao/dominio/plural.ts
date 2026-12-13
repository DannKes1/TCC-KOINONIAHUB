// Quantidade com a palavra no singular ou no plural: "1 restante", "2 restantes".
// Antes ficava repetida nos Painéis da gestão e do Professor.
export function plural(n: number, singular: string, pluralTexto: string) {
  return `${n} ${n === 1 ? singular : pluralTexto}`;
}
