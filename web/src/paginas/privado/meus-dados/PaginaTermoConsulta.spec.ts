import { flushPromises, mount } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaTermoConsulta from "./PaginaTermoConsulta.vue";
import { obterMeusDados } from "../../../aplicacao/servicos/meusDadosServico";

// Testes manuais das telas 8 a 11 (16/12/2026): a consulta do Termo de Uso e Sigilo por quem já
// aceitou é uma página do sistema, aberta por Meus Dados. Só a apresentação muda: o texto
// exibido é o mesmo da versão vigente.
const TEXTO = [
  "TERMO DE USO E SIGILO DO KOINONIAHUB",
  "",
  "O KoinoniaHub é um sistema utilizado para apoiar a gestão da EBD.",
  "",
  "Ao aceitar este Termo, o usuário se compromete a:",
  "",
  "1. utilizar as informações somente para a EBD;",
  "2. acessar somente o necessário;",
].join("\n");

vi.mock("../../../aplicacao/servicos/termoServico", async (original) => ({
  ...(await original<typeof import("../../../aplicacao/servicos/termoServico")>()),
  obterTermoVigente: vi.fn(async () => ({
    versao: "1.0",
    vigenteDesde: "2026-10-01T00:00:00Z",
    texto: TEXTO,
    hash: "h",
    igreja: { nome: "4ª Igreja Presbiteriana do Teste", email: "secretaria@igreja.teste", telefone: "69999999999" },
  })),
}));

vi.mock("../../../aplicacao/servicos/meusDadosServico", () => ({
  obterMeusDados: vi.fn(async () => ({
    aceiteTermo: { versao: "1.0", aceitoEm: "2026-12-13T15:30:00Z", meio: "Login", vigente: true },
  })),
}));

async function montar() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/meus-dados", component: { template: "<div />" } },
      { path: "/meus-dados/termo", component: PaginaTermoConsulta },
    ],
  });
  await router.push("/meus-dados/termo");
  await router.isReady();
  const wrapper = mount({ template: "<RouterView />" }, { global: { plugins: [router, PrimeVue] } });
  await flushPromises();
  return { wrapper, router };
}

describe("PaginaTermoConsulta", () => {
  it("cabeçalho com voltar a Meus Dados, título, versão e vigência", async () => {
    const { wrapper, router } = await montar();

    expect(wrapper.get("h2.page-header-titulo").text()).toBe("Termo de Uso e Sigilo");
    expect(wrapper.get(".page-header-subtitulo").text()).toBe("Versão 1.0 · vigente desde 01/10/2026");
    const voltar = wrapper.get(".page-header-voltar");
    expect(voltar.text()).toContain("Meus Dados");
    await voltar.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/meus-dados");
    wrapper.unmount();
  });

  it("quadro do aceite com versão, data, hora e meio, e quadro da igreja com o contato", async () => {
    const { wrapper } = await montar();

    const aceite = wrapper.get('[data-testid="termo-consulta-aceite"]');
    expect(aceite.get("h3").text()).toBe("Seu aceite");
    expect(aceite.text()).toMatch(/Versão 1\.0, aceito em \d{2}\/\d{2}\/\d{4},? \d{2}:\d{2} \(após o login\)/);
    expect(wrapper.get('[data-testid="termo-igreja-nome"]').text()).toBe("4ª Igreja Presbiteriana do Teste");
    expect(wrapper.get('[data-testid="termo-igreja-contato"]').text()).toBe("secretaria@igreja.teste · 69999999999");
    wrapper.unmount();
  });

  it("o texto inteiro, linha a linha igual ao recebido, sem caixa de rolagem; a lista com papel de lista", async () => {
    const { wrapper } = await montar();

    const texto = wrapper.get('[data-testid="termo-texto"]');
    expect(texto.attributes("tabindex")).toBeUndefined();
    const linhas = texto.findAll('[data-testid="termo-linha"]').map((l) => l.element.textContent);
    expect(linhas).toEqual(TEXTO.split("\n").filter((l) => l !== ""));
    expect(linhas.join("")).toBe(TEXTO.replace(/\n/g, ""));

    const lista = texto.get('[role="list"]');
    expect(lista.findAll('[role="listitem"]').map((i) => i.text().slice(0, 2))).toEqual(["1.", "2."]);
    expect(lista.findAll(".termo-item")).toHaveLength(2);
    wrapper.unmount();
  });

  it("sem aceite registrado, o quadro diz que o aceite está pendente", async () => {
    vi.mocked(obterMeusDados).mockResolvedValueOnce({ aceiteTermo: null } as never);
    const { wrapper } = await montar();
    expect(wrapper.get('[data-testid="termo-consulta-aceite"]').text()).toContain("Aceite pendente");
    wrapper.unmount();
  });
});
