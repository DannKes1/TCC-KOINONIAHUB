import { DICA_TERMO_PENDENTE, TERMO_PENDENTE, contaJaTemSenha, resumirAcessoUsuario, resumirTermoUsuario, contatoDaIgreja, resumirMeuAceite } from "./termoUsuario";

// RF43 / RNF 43.1: a lista de Usuários mostra a versão e a data e hora do aceite de
// cada conta (não só em tooltip, que não existe no celular).
describe("resumirTermoUsuario (RF43)", () => {
  const aceite = { versao: "1.0", aceitoEm: "2026-10-18T17:05:00Z", meio: "Login", vigente: true };
  const quandoEsperado = new Date(aceite.aceitoEm).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  it("sem aceite → 'Pendente', sem data", () => {
    const resumo = resumirTermoUsuario(null);
    expect(resumo.rotulo).toBe(TERMO_PENDENTE);
    expect(resumo.severidade).toBe("warn");
    expect(resumo.quando).toBe("");
    expect(resumo.dica).toBe(DICA_TERMO_PENDENTE);
  });

  it("aceite da versão vigente → 'Aceito vX' com a data e hora", () => {
    const resumo = resumirTermoUsuario(aceite);
    expect(resumo.rotulo).toBe("Aceito v1.0");
    expect(resumo.severidade).toBe("success");
    expect(resumo.quando).toBe(quandoEsperado);
    expect(resumo.quando).toMatch(/^\d{2}\/\d{2}\/\d{4},? \d{2}:\d{2}$/);
    expect(resumo.dica).toBe(`Aceito em ${quandoEsperado}.`);
  });

  it("aceite de versão anterior → 'Versão anterior (vX)' em alerta, com a data", () => {
    const resumo = resumirTermoUsuario({ ...aceite, vigente: false });
    expect(resumo.rotulo).toBe("Versão anterior (v1.0)");
    expect(resumo.severidade).toBe("warn");
    expect(resumo.quando).toBe(quandoEsperado);
    expect(resumo.dica).toContain("a versão vigente ainda está pendente");
  });

  it("data inválida → sem 'quando', mas o rótulo continua", () => {
    const resumo = resumirTermoUsuario({ ...aceite, aceitoEm: "" });
    expect(resumo.rotulo).toBe("Aceito v1.0");
    expect(resumo.quando).toBe("");
  });
});

// Revisão de usabilidade (13/12/2026): coluna "Acesso" com uma etiqueta só e a linha do
// aceite sempre que houver (RNF 43.1).
describe("resumirAcessoUsuario", () => {
  const vigente = { versao: "1.0", aceitoEm: "2026-12-13T15:30:00Z", meio: "Login", vigente: true };

  it("prioridade: Inativo, Ainda não criou a senha, Termo pendente; sem pendência, só o aceite", () => {
    expect(resumirAcessoUsuario({ ativo: false, convitePendente: true, aceiteTermo: vigente }).etiqueta?.texto).toBe("Inativo");
    expect(resumirAcessoUsuario({ ativo: true, convitePendente: true, aceiteTermo: null }).etiqueta?.texto).toBe(
      "Ainda não criou a senha",
    );
    expect(resumirAcessoUsuario({ ativo: true, convitePendente: false, aceiteTermo: null }).etiqueta?.texto).toBe(
      "Termo pendente",
    );
    expect(
      resumirAcessoUsuario({ ativo: true, convitePendente: false, aceiteTermo: { ...vigente, vigente: false } }).etiqueta
        ?.texto,
    ).toBe("Termo de versão anterior");

    const ok = resumirAcessoUsuario({ ativo: true, convitePendente: false, aceiteTermo: vigente });
    expect(ok.etiqueta).toBeNull();
    expect(ok.aceite).toMatch(/^Termo v1\.0 aceito em \d{2}\/\d{2}\/\d{4},? \d{2}:\d{2}$/);
  });

  // Testes manuais de 16/12/2026: com link pendente, "Ainda não criou a senha" só para conta
  // sem aceite do Termo (nunca entrou). Com aceite, a conta já tem senha e o link é de
  // redefinição: "Link de acesso pendente".
  it("link pendente: sem aceite, Ainda não criou a senha; com aceite, Link de acesso pendente", () => {
    expect(resumirAcessoUsuario({ ativo: true, convitePendente: true, aceiteTermo: null }).etiqueta).toEqual({
      texto: "Ainda não criou a senha",
      severidade: "warn",
    });
    const redefinicao = resumirAcessoUsuario({ ativo: true, convitePendente: true, aceiteTermo: vigente });
    expect(redefinicao.etiqueta).toEqual({ texto: "Link de acesso pendente", severidade: "warn" });
    expect(redefinicao.aceite).toContain("Termo v1.0 aceito em");
    expect(
      resumirAcessoUsuario({ ativo: true, convitePendente: true, aceiteTermo: { ...vigente, vigente: false } }).etiqueta
        ?.texto,
    ).toBe("Link de acesso pendente");
  });

  it("contaJaTemSenha: sem convite pendente, sim; com convite, só com aceite", () => {
    expect(contaJaTemSenha({ convitePendente: false, aceiteTermo: null })).toBe(true);
    expect(contaJaTemSenha({ convitePendente: true, aceiteTermo: null })).toBe(false);
    expect(contaJaTemSenha({ convitePendente: true, aceiteTermo: vigente })).toBe(true);
  });

  it("conta inativa com aceite continua mostrando a versão e a data e hora (RNF 43.1)", () => {
    const r = resumirAcessoUsuario({ ativo: false, convitePendente: false, aceiteTermo: vigente });
    expect(r.aceite).toContain("Termo v1.0 aceito em");
  });
});

// RF43 e RNF 42.7 (16/12/2026): o resumo do próprio aceite e o canal da igreja, usados em Meus
// Dados, no Termo do aceite e na consulta do Termo.
describe("resumirMeuAceite e contatoDaIgreja", () => {
  it("resumo com versão, data e hora e o meio; null sem aceite", () => {
    const r = resumirMeuAceite({ versao: "1.0", aceitoEm: "2026-12-13T15:30:00Z", meio: "Login", vigente: true });
    expect(r!.texto).toMatch(/^Versão 1\.0, aceito em \d{2}\/\d{2}\/\d{4},? \d{2}:\d{2} \(após o login\)$/);
    expect(r!.vigente).toBe(true);
    expect(resumirMeuAceite(null)).toBeNull();
  });

  it("contato com e-mail e telefone; vazio quando a igreja não informou nenhum", () => {
    expect(contatoDaIgreja({ nome: "IPB", email: "a@b.c", telefone: "(69) 9999" })).toBe("a@b.c · (69) 9999");
    expect(contatoDaIgreja({ nome: "IPB", email: " ", telefone: null })).toBe("");
    expect(contatoDaIgreja(null)).toBe("");
  });
});
