import { mount } from "@vue/test-utils";

import BarraAcoesFixa from "./BarraAcoesFixa.vue";

// A barra vai de borda a borda, e o resumo e os botões ficam dentro da largura do
// conteúdo quando ela é informada (Salvar e Consolidar perto da lista no computador).
describe("BarraAcoesFixa", () => {
  it("sem largura do conteúdo, o interior não tem limite", () => {
    const w = mount(BarraAcoesFixa, { slots: { default: "<button>Salvar</button>" } });
    expect(w.get(".barra-acoes-fixa-interno").attributes("style")).toBeUndefined();
    expect(w.get('[data-testid="barra-acoes"]').text()).toBe("Salvar");
  });

  it("com largura do conteúdo, o interior fica limitado a ela", () => {
    const w = mount(BarraAcoesFixa, {
      props: { larguraConteudo: "1120px" },
      slots: { default: "<button>Salvar</button>", resumo: "<span>Presentes: 3 de 5</span>" },
    });
    expect(w.get(".barra-acoes-fixa-interno").attributes("style")).toContain("max-width: 1120px");
    expect(w.get(".barra-acoes-fixa-resumo").text()).toBe("Presentes: 3 de 5");
  });
});
