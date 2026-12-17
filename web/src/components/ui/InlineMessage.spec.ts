import { mount } from "@vue/test-utils";

import InlineMessage from "./InlineMessage.vue";

// Revisão de usabilidade (13/12/2026): cada tipo de mensagem tem ícone, o erro é
// anunciado ao leitor de tela e a informação deixa o azul que parecia link.
describe("InlineMessage", () => {
  it("sem texto não mostra nada", () => {
    expect(mount(InlineMessage, { props: { texto: "" } }).find(".inline-message").exists()).toBe(false);
  });

  it("erro (padrão) com ícone e papel de alerta", () => {
    const w = mount(InlineMessage, { props: { texto: "Falhou." } });
    expect(w.get(".inline-message").attributes("role")).toBe("alert");
    expect(w.get(".inline-message i").classes()).toContain("pi-times-circle");
    expect(w.text()).toBe("Falhou.");
  });

  it("informação em cinza, com ícone e papel de status", () => {
    const w = mount(InlineMessage, { props: { texto: "Só aulas Consolidadas contam.", tipo: "info" } });
    const el = w.get(".inline-message");
    expect(el.attributes("role")).toBe("status");
    expect(el.attributes("style")).toContain("color: rgb(55, 65, 81)");
    expect(w.get(".inline-message i").classes()).toContain("pi-info-circle");
  });
});
