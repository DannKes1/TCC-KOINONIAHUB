import { defineComponent, ref } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import { campoData, campoDecimal, campoInteiro, campoOpcao, usarFiltrosNaUrl } from "./usarFiltrosNaUrl";

// Estado das telas na URL (quarto grupo): leitura ao abrir, valor inválido ignorado,
// gravação com router.replace sem o padrão e volta ao padrão quando o endereço perde o
// parâmetro com a tela aberta.
const DIA_PADRAO = new Date(2026, 11, 9);

const Tela = defineComponent({
  setup() {
    const situacao = ref<"ativas" | "inativas" | null>("ativas");
    const turma = ref<number | null>(null);
    const dia = ref<Date | null>(DIA_PADRAO);
    const limiar = ref<number>(75);
    usarFiltrosNaUrl({
      situacao: campoOpcao(situacao, { ativas: "ativas", inativas: "inativas", todas: null }, "ativas"),
      turma: campoInteiro<number | null>(turma, null, 1, 999),
      dia: campoData(dia, DIA_PADRAO),
      limiar: campoDecimal(limiar, 75, 0, 100),
    });
    return { situacao, turma, dia, limiar };
  },
  template: "<div />",
});

async function montar(endereco: string) {
  const router: Router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/tela", component: Tela },
      { path: "/outra", component: { template: "<div />" } },
    ],
  });
  await router.push(endereco);
  await router.isReady();
  const wrapper = mount({ template: "<RouterView />" }, { global: { plugins: [router] } });
  await flushPromises();
  const tela = () => wrapper.findComponent(Tela).vm as unknown as {
    situacao: string | null;
    turma: number | null;
    dia: Date | null;
    limiar: number;
  };
  return { router, wrapper, tela };
}

describe("usarFiltrosNaUrl", () => {
  it("ao abrir, lê os parâmetros válidos do endereço", async () => {
    const { tela, wrapper } = await montar("/tela?situacao=todas&turma=12&dia=2026-01-31&limiar=60.5");

    expect(tela().situacao).toBeNull();
    expect(tela().turma).toBe(12);
    expect(tela().dia).toEqual(new Date(2026, 0, 31));
    expect(tela().limiar).toBe(60.5);
    wrapper.unmount();
  });

  it("valor inválido é ignorado: vale o padrão e o parâmetro sai do endereço; os demais ficam", async () => {
    const { tela, router, wrapper } = await montar(
      "/tela?situacao=arquivadas&turma=0&dia=2026-02-30&limiar=abc&outro=1",
    );

    expect(tela().situacao).toBe("ativas");
    expect(tela().turma).toBeNull();
    expect(tela().dia).toEqual(DIA_PADRAO);
    expect(tela().limiar).toBe(75);
    expect(router.currentRoute.value.query).toEqual({ outro: "1" });
    wrapper.unmount();
  });

  it("cada mudança grava o endereço com replace, sem o valor padrão", async () => {
    const { tela, router, wrapper } = await montar("/tela");
    const push = vi.spyOn(router, "push");
    const replace = vi.spyOn(router, "replace");

    tela().situacao = "inativas";
    tela().turma = 7;
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ situacao: "inativas", turma: "7" });

    tela().situacao = "ativas";
    tela().dia = new Date(2026, 10, 1);
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ turma: "7", dia: "2026-11-01" });

    expect(replace).toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("o endereço sem parâmetros com a tela aberta (menu) volta os campos ao padrão", async () => {
    const { tela, router, wrapper } = await montar("/tela?situacao=inativas&turma=3");
    expect(tela().situacao).toBe("inativas");

    await router.push("/tela");
    await flushPromises();

    expect(tela().situacao).toBe("ativas");
    expect(tela().turma).toBeNull();
    wrapper.unmount();
  });

  it("ao sair para outra tela, não grava nada no endereço dela", async () => {
    const { router, wrapper } = await montar("/tela?situacao=inativas");

    await router.push("/outra");
    await flushPromises();

    expect(router.currentRoute.value.fullPath).toBe("/outra");
    wrapper.unmount();
  });

  it("campos prontos: limites e formatos", () => {
    const inteiro = campoInteiro(ref<number | null>(null), null, 1, 50);
    expect(inteiro.ler("50")).toBe(50);
    expect(inteiro.ler("51")).toBeUndefined();
    expect(inteiro.ler("2.5")).toBeUndefined();
    expect(inteiro.ler("-1")).toBeUndefined();

    const decimal = campoDecimal(ref(0), 0, 0, 100);
    expect(decimal.ler("99.5")).toBe(99.5);
    expect(decimal.ler("100.1")).toBeUndefined();
    expect(decimal.ler("1e2")).toBeUndefined();

    const data = campoData(ref<Date | null>(null), null);
    expect(data.ler("2028-02-29")).toEqual(new Date(2028, 1, 29));
    expect(data.ler("2026-13-01")).toBeUndefined();
    expect(data.ler("09/12/2026")).toBeUndefined();
    expect(data.escrever(new Date(2026, 0, 5))).toBe("2026-01-05");

    const opcao = campoOpcao(ref<string | null>("true"), { ativos: "true", todos: null }, "true");
    expect(opcao.ler("todos")).toBeNull();
    expect(opcao.ler("constructor")).toBeUndefined();
    expect(opcao.escrever(null)).toBe("todos");
  });
});
