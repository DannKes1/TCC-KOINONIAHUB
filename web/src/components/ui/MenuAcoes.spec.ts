import { flushPromises, mount } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import type { MenuItem } from "primevue/menuitem";

import MenuAcoes from "./MenuAcoes.vue";

// Etapa 6.4: o ⋮ reúne as ações secundárias de um item; itens com `visible: false`
// não entram e, sem itens visíveis, o botão nem aparece.
function montar(itens: MenuItem[]) {
  return mount(MenuAcoes, {
    attachTo: document.body,
    props: { itens, rotulo: "Mais ações da aula" },
    global: { plugins: [PrimeVue] },
  });
}

describe("MenuAcoes", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("abre o menu com os itens visíveis e executa o comando do item", async () => {
    const executado: string[] = [];
    const w = montar([
      { label: "Ver presenças", icon: "pi pi-list-check", command: () => executado.push("presencas") },
      { label: "Consolidar", icon: "pi pi-lock", visible: false, command: () => executado.push("consolidar") },
      { label: "Reabrir", icon: "pi pi-lock-open", visible: () => true, command: () => executado.push("reabrir") },
    ]);

    const botao = w.find('[data-testid="menu-acoes"]');
    expect(botao.exists()).toBe(true);
    expect(botao.attributes("aria-label")).toBe("Mais ações da aula");

    await botao.trigger("click");
    await flushPromises();

    const rotulos = Array.from(document.querySelectorAll(".p-menu .p-menu-item-label")).map(
      (el) => el.textContent?.trim(),
    );
    expect(rotulos).toEqual(["Ver presenças", "Reabrir"]);

    (document.querySelector(".p-menu .p-menu-item-link") as HTMLElement).click();
    await flushPromises();
    expect(executado).toEqual(["presencas"]);

    w.unmount();
  });

  it("não renderiza o botão quando nenhum item está visível", () => {
    const w = montar([{ label: "Consolidar", visible: false }]);
    expect(w.find('[data-testid="menu-acoes"]').exists()).toBe(false);
    w.unmount();
  });
});

// Ajuste de 14/12/2026: o ⋮ só existe com duas ou mais ações; com uma ação comum só, ela vira
// botão direto, com o testid do item.
describe("MenuAcoes — uma ação só vira botão", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("uma ação visível (os separadores não contam): botão com rótulo, que executa o comando", async () => {
    const executado: string[] = [];
    const w = montar([
      { label: "Gerar link de acesso", icon: "pi pi-link", testid: "usuario-convite", command: () => executado.push("link") },
      { separator: true },
      { label: "Escondido", visible: false },
    ]);

    expect(w.find('[data-testid="menu-acoes"]').exists()).toBe(false);
    const botao = w.get('[data-testid="usuario-convite"]');
    expect(botao.text()).toContain("Gerar link de acesso");
    await botao.trigger("click");
    expect(executado).toEqual(["link"]);
    w.unmount();
  });

  it("ação comum única sem testid usa o testid padrão", () => {
    const w = montar([{ label: "Ativar matéria", command: () => undefined }]);
    const botao = w.get('[data-testid="menu-acao-unica"]');
    expect(botao.text()).toContain("Ativar matéria");
    expect(botao.classes()).not.toContain("p-button-danger");
    w.unmount();
  });

  // Decisão do autor de 15/12/2026: ação de perigo nunca vira botão direto.
  it("ação única de perigo fica no ⋮, em vermelho dentro do menu", async () => {
    const executado: string[] = [];
    const w = montar([
      {
        label: "Inativar matéria",
        class: "menu-item-perigo",
        testid: "materia-alternar-ativo",
        command: () => executado.push("inativar"),
      },
    ]);

    expect(w.find('[data-testid="materia-alternar-ativo"]').exists()).toBe(false);
    expect(w.find('[data-testid="menu-acao-unica"]').exists()).toBe(false);
    await w.get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    const itens = Array.from(document.querySelectorAll<HTMLElement>(".p-menu .p-menu-item"));
    expect(itens.map((el) => el.textContent?.trim())).toEqual(["Inativar matéria"]);
    expect(itens[0]!.classList).toContain("menu-item-perigo");

    itens[0]!.querySelector<HTMLElement>(".p-menu-item-link")!.click();
    await flushPromises();
    expect(executado).toEqual(["inativar"]);
    w.unmount();
  });
});

// Decisão do autor de 15/12/2026: dica "Mais ações" ao passar o mouse no ⋮, só onde há
// mouse (no toque ela apareceria junto com o menu).
describe("MenuAcoes — dica Mais ações", () => {
  const original = window.matchMedia;

  function definirMouse(comMouse: boolean) {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: query === "(hover: hover)" ? comMouse : false,
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }),
    });
  }

  beforeEach(() => {
    document.body.innerHTML = "";
  });

  afterEach(() => {
    Object.defineProperty(window, "matchMedia", { configurable: true, writable: true, value: original });
  });

  const duasAcoes: MenuItem[] = [{ label: "Editar" }, { label: "Inativar", class: "menu-item-perigo" }];

  it("com mouse, passar sobre o ⋮ mostra 'Mais ações'", async () => {
    definirMouse(true);
    const w = montar(duasAcoes);
    await w.get('[data-testid="menu-acoes"]').trigger("mouseenter");
    await flushPromises();
    expect(document.querySelector(".p-tooltip")?.textContent?.trim()).toBe("Mais ações");
    w.unmount();
  });

  it("no toque, sem dica", async () => {
    definirMouse(false);
    const w = montar(duasAcoes);
    await w.get('[data-testid="menu-acoes"]').trigger("mouseenter");
    await flushPromises();
    expect(document.querySelector(".p-tooltip")).toBeNull();
    w.unmount();
  });
});

// Decisão do autor de 16/12/2026: a exceção é do item. `sempreNoMenu` mantém a ação no ⋮ mesmo
// sozinha (só "Reabrir aula"), e `rotuloCurto` é o texto do botão direto, com o rótulo inteiro
// como nome acessível. No ⋮, o item mostra o rótulo inteiro.
describe("MenuAcoes — sempreNoMenu e rotuloCurto", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("item com sempreNoMenu continua no ⋮ mesmo sozinho", () => {
    const w = montar([{ label: "Reabrir aula", testid: "aula-reabrir", sempreNoMenu: true }]);
    expect(w.find('[data-testid="menu-acoes"]').exists()).toBe(true);
    expect(w.find('[data-testid="aula-reabrir"]').exists()).toBe(false);
    w.unmount();
  });

  it("ação única com rotuloCurto: o botão mostra o rótulo curto e o leitor de tela ouve o inteiro", async () => {
    const executado: string[] = [];
    const w = montar([
      {
        label: "Histórico de presenças",
        rotuloCurto: "Histórico",
        icon: "pi pi-calendar",
        testid: "aluno-historico",
        command: () => executado.push("historico"),
      },
    ]);

    const botao = w.get('[data-testid="aluno-historico"]');
    expect(botao.text()).toBe("Histórico");
    expect(botao.attributes("aria-label")).toBe("Histórico de presenças");
    await botao.trigger("click");
    expect(executado).toEqual(["historico"]);
    w.unmount();
  });

  it("sem rotuloCurto, o botão não ganha aria-label (o texto visível já é o nome)", () => {
    const w = montar([{ label: "Gerar link de acesso", testid: "usuario-convite" }]);
    expect(w.get('[data-testid="usuario-convite"]').attributes("aria-label")).toBeUndefined();
    w.unmount();
  });

  it("no ⋮, o item com rotuloCurto mostra o rótulo inteiro", async () => {
    const w = montar([
      { label: "Histórico de presenças", rotuloCurto: "Histórico" },
      { label: "Inativar matrícula", class: "menu-item-perigo" },
    ]);
    await w.get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    const rotulos = Array.from(document.querySelectorAll(".p-menu .p-menu-item-label")).map((el) => el.textContent?.trim());
    expect(rotulos).toEqual(["Histórico de presenças", "Inativar matrícula"]);
    w.unmount();
  });
});
