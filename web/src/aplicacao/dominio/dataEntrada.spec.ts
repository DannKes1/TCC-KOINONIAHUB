import { aulasEmAbertoIncluidas, diaDoInstante, diaIso, textoAulasIncluidas } from "./dataEntrada";

// RF27 / RNF 27.7: quantas aulas Em aberto passam a incluir o aluno com a data de entrada.
const aula = (dia: number, situacao = "EmAberto") => ({
  data: new Date(2026, 10, dia, 0, 0).toISOString(), // meia-noite local, como a tela grava
  situacao,
});

describe("dataEntrada", () => {
  it("dia local como aaaa-mm-dd, também de um instante gravado", () => {
    expect(diaIso(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(diaDoInstante(new Date(2026, 10, 9, 23, 30).toISOString())).toBe("2026-11-09");
    expect(diaDoInstante("x")).toBe("");
  });

  it("conta só as Em aberto entre a nova data (inclusive) e o limite (exclusive)", () => {
    const aulas = [aula(2), aula(9), aula(9, "Consolidada"), aula(16, "NaoRealizada"), aula(23), aula(30)];
    expect(aulasEmAbertoIncluidas(aulas, new Date(2026, 10, 9), new Date(2026, 10, 30))).toBe(2);
    expect(aulasEmAbertoIncluidas(aulas, new Date(2026, 10, 1), new Date(2026, 10, 30))).toBe(3);
  });

  it("nova data igual ou posterior ao limite: nenhuma", () => {
    const aulas = [aula(9), aula(16)];
    expect(aulasEmAbertoIncluidas(aulas, new Date(2026, 10, 16), new Date(2026, 10, 16))).toBe(0);
    expect(aulasEmAbertoIncluidas(aulas, new Date(2026, 10, 20), new Date(2026, 10, 16))).toBe(0);
  });

  it("texto do aviso no singular, no plural e sem aula", () => {
    expect(textoAulasIncluidas(0)).toBe("Nenhuma aula Em aberto passa a incluir o aluno.");
    expect(textoAulasIncluidas(1)).toContain("1 aula Em aberto passa a incluir o aluno.");
    expect(textoAulasIncluidas(3)).toContain("3 aulas Em aberto passam a incluir o aluno.");
    expect(textoAulasIncluidas(3)).toContain("o Administrador reabre a aula");
  });
});
