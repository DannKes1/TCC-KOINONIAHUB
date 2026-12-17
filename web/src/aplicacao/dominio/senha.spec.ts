import { MENSAGEM_SENHA_ESPACO_NAS_PONTAS, temEspacoNasPontas } from "./senha";

// Mesma regra da API: espaço no começo ou no fim da senha é recusado, no meio vale.
describe("senha sem espaço nas pontas", () => {
  it("recusa espaço, tabulação ou só espaços nas pontas", () => {
    for (const s of ["segredo1 ", " segredo1", "segredo1\t", "      "]) expect(temEspacoNasPontas(s), s).toBe(true);
  });

  it("aceita espaço no meio e senha vazia (a obrigatoriedade é outra regra)", () => {
    for (const s of ["segredo 1", "segredo1", ""]) expect(temEspacoNasPontas(s), s).toBe(false);
    expect(MENSAGEM_SENHA_ESPACO_NAS_PONTAS).toBe("A senha não pode começar nem terminar com espaço.");
  });
});
