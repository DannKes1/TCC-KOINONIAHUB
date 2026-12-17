import { describe, expect, it } from "vitest";

import { descricaoPerfil, rotuloPerfil } from "./perfis";

describe("rotuloPerfil", () => {
  it("exibe Usuario com acento e mantém os demais perfis", () => {
    expect(rotuloPerfil("Usuario")).toBe("Usuário");
    for (const perfil of ["Admin", "Pastor", "Superintendente", "Professor"]) {
      expect(rotuloPerfil(perfil)).toBe(perfil);
    }
  });

  it("vazio ou ausente fica vazio", () => {
    expect(rotuloPerfil("")).toBe("");
    expect(rotuloPerfil(null)).toBe("");
    expect(rotuloPerfil(undefined)).toBe("");
  });
});

// Revisão de usabilidade (13/12/2026), R2-NU2: cada perfil tem a frase do campo Perfil.
describe("descricaoPerfil", () => {
  it("frase para os cinco perfis e vazio para valor desconhecido", () => {
    for (const perfil of ["Admin", "Pastor", "Superintendente", "Professor", "Usuario"]) {
      expect(descricaoPerfil(perfil), perfil).not.toBe("");
      expect(descricaoPerfil(perfil), perfil).not.toContain(";");
    }
    expect(descricaoPerfil("Professor")).toContain("Atribuições");
    expect(descricaoPerfil("Outro")).toBe("");
  });
});
