import { ehVinculoAluno, tambemAluno, temMatricula } from "./vinculoTurma";

describe("vínculos da conta com a turma (RF5, RF6)", () => {
  it("só aluno: tem matrícula, sem segunda etiqueta", () => {
    const t = { vinculo: "Aluno", matriculado: true };
    expect(ehVinculoAluno(t)).toBe(true);
    expect(temMatricula(t)).toBe(true);
    expect(tambemAluno(t)).toBe(false);
  });

  it("professor e aluno da mesma turma: tem matrícula e a segunda etiqueta", () => {
    const t = { vinculo: "Professor", matriculado: true };
    expect(ehVinculoAluno(t)).toBe(false);
    expect(temMatricula(t)).toBe(true);
    expect(tambemAluno(t)).toBe(true);
  });

  it("só professor ou auxiliar: sem matrícula", () => {
    for (const vinculo of ["Professor", "Auxiliar"]) {
      const t = { vinculo, matriculado: false };
      expect(temMatricula(t)).toBe(false);
      expect(tambemAluno(t)).toBe(false);
    }
  });
});
