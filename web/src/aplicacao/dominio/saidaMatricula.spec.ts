import { comTextoSaida, textoSaida } from "./saidaMatricula";

describe("textoSaida (RF35 / RF37)", () => {
  it("matrícula ativa ou campo ausente: sem texto", () => {
    expect(textoSaida({ matriculaAtiva: true, dataSaida: null })).toBeNull();
    expect(textoSaida({})).toBeNull();
  });

  it("quem saiu: dia da saída no calendário local", () => {
    // 15h locais: o dia é o mesmo em qualquer fuso do Brasil.
    const saida = new Date(2026, 8, 9, 15, 0).toISOString();
    expect(textoSaida({ matriculaAtiva: false, dataSaida: saida })).toBe("Saiu em 09/09/2026");
  });

  it("comTextoSaida: cada linha ganha o campo saida, vazio para a matrícula ativa", () => {
    const saida = new Date(2026, 8, 9, 15, 0).toISOString();
    const linhas = comTextoSaida([
      { nome: "Ana", matriculaAtiva: true, dataSaida: null },
      { nome: "Bruno", matriculaAtiva: false, dataSaida: saida },
    ]);
    expect(linhas.map((l) => [l.nome, l.saida])).toEqual([["Ana", ""], ["Bruno", "Saiu em 09/09/2026"]]);
  });

  it("quem saiu sem data legível: texto sem data", () => {
    expect(textoSaida({ matriculaAtiva: false, dataSaida: null })).toBe("Saiu da turma");
    expect(textoSaida({ matriculaAtiva: false, dataSaida: "x" })).toBe("Saiu da turma");
  });
});
