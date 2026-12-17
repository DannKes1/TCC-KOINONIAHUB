import { flushPromises, mount } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import { ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaMinhaFrequencia from "./PaginaMinhaFrequencia.vue";
import { obterMinhaFrequencia } from "../../../aplicacao/servicos/meusDadosServico";
import { esquecerOrigens, registrarOrigem } from "../../../aplicacao/rotas/origemNavegacao";

// Ajustes D1 e D3: aberta pelo Painel, Minha frequência volta para o Painel; pelas outras
// telas (ou sem origem conhecida), para Minhas Turmas. O subtítulo diz o nome da turma
// (revisão de usabilidade, 13/12/2026: sem o prefixo "Turma", que repetia).
// Serviço da API simulado.
const compacta = ref(true);
vi.mock("../../../aplicacao/composables/usarTelaCompacta", () => ({
  usarTelaCompacta: () => compacta,
}));

vi.mock("../../../aplicacao/servicos/meusDadosServico", () => ({
  obterMinhaFrequencia: vi.fn(async (departamentoId: number) => ({
    departamentoId,
    nomeDepartamento: "Jovens",
    // Meio do dia: a data local é a mesma em qualquer fuso das Américas.
    dataInicio: "2026-08-16T15:00:00Z",
    dataFim: "2026-11-14T15:00:00Z",
    totalAulas: 0,
    presentes: 0,
    ausentesMarcados: 0,
    naoRegistrado: 0,
    percentualPresenca: 0,
    aulas: [],
    aulasPendentes: [],
  })),
}));

async function montar(...caminhos: string[]) {
  const Vazio = { template: "<div />" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: Vazio },
      { path: "/minhas-turmas", component: Vazio },
      { path: "/departamentos/:departamentoId/minha-frequencia", component: PaginaMinhaFrequencia },
    ],
  });
  router.afterEach(registrarOrigem);
  for (const caminho of caminhos) await router.push(caminho);
  await router.isReady();

  const wrapper = mount({ template: "<RouterView />" }, { global: { plugins: [router, PrimeVue] } });
  await flushPromises();
  return { wrapper, router };
}

describe("PaginaMinhaFrequencia — voltar e cabeçalho (ajustes D1 e D3)", () => {
  beforeEach(() => {
    esquecerOrigens();
  });

  it("o subtítulo é o nome da turma, sem o prefixo \"Turma\"", async () => {
    const { wrapper } = await montar("/minhas-turmas", "/departamentos/7/minha-frequencia");

    expect(wrapper.get("h2.page-header-titulo").text()).toBe("Minha frequência");
    expect(wrapper.get(".page-header-subtitulo").text()).toBe("Jovens");
    expect(wrapper.get('[data-testid="minha-frequencia-periodo"]').text()).toContain("16/08/2026 a 14/11/2026");
    wrapper.unmount();
  });

  it("aberta pelo Painel volta para o Painel; por Minhas Turmas ou sem origem, para Minhas Turmas", async () => {
    const peloPainel = await montar("/", "/departamentos/7/minha-frequencia");
    expect(peloPainel.wrapper.get(".page-header-voltar").text()).toBe("Painel");
    await peloPainel.wrapper.get(".page-header-voltar").trigger("click");
    await flushPromises();
    expect(peloPainel.router.currentRoute.value.path).toBe("/");
    peloPainel.wrapper.unmount();

    const porMinhasTurmas = await montar("/minhas-turmas", "/departamentos/7/minha-frequencia");
    expect(porMinhasTurmas.wrapper.get(".page-header-voltar").text()).toBe("Minhas Turmas");
    porMinhasTurmas.wrapper.unmount();

    esquecerOrigens();
    const semOrigem = await montar("/departamentos/7/minha-frequencia");
    expect(semOrigem.wrapper.get(".page-header-voltar").text()).toBe("Minhas Turmas");
    await semOrigem.wrapper.get(".page-header-voltar").trigger("click");
    await flushPromises();
    expect(semOrigem.router.currentRoute.value.path).toBe("/minhas-turmas");
    semOrigem.wrapper.unmount();
  });
});

// Quarto grupo: "Não registrado" saiu da tela. Pela regra de aluno da aula, numa aula
// Consolidada é aluno quem tem registro, então o valor é sempre zero; o campo continua na API.
describe("PaginaMinhaFrequencia — sem \"Não registrado\" (quarto grupo)", () => {
  it("nem o card nem a frase das aulas sem chamada aparecem, mesmo com valor na resposta", async () => {
    vi.mocked(obterMinhaFrequencia).mockResolvedValueOnce({
      departamentoId: 7, nomeDepartamento: "Jovens",
      dataInicio: "2026-08-16T15:00:00Z", dataFim: "2026-11-14T15:00:00Z",
      totalAulas: 3, presentes: 2, ausentesMarcados: 1, naoRegistrado: 4, percentualPresenca: 66.67,
      aulas: [], aulasPendentes: [],
    } as any);
    const { wrapper } = await montar("/departamentos/7/minha-frequencia");

    expect(wrapper.get('[data-testid="minha-frequencia-legenda"]').text()).toBe(
      "2 presenças em 3 aulas com chamada fechada.",
    );
    expect(wrapper.text()).not.toContain("Não registrado");
    expect(wrapper.text()).not.toContain("ainda não tiveram a");
    wrapper.unmount();
  });
});

// Grupo 6c: o percentual tem o mesmo texto do Painel do aluno (vírgula, até duas casas) e o
// traço quando o aluno ainda não tem aula com a chamada fechada.
describe("PaginaMinhaFrequencia — percentual (Grupo 6c)", () => {
  it("sem aula com a chamada fechada, o card mostra o traço e não 0%", async () => {
    const { wrapper } = await montar("/departamentos/7/minha-frequencia");

    const card = wrapper.findAll(".card-indicador").find((c) => c.text().includes("Frequência"))!;
    expect(card.text()).toContain("—");
    expect(wrapper.text()).not.toContain("0.00%");
    expect(wrapper.text()).not.toContain("0%");
    wrapper.unmount();
  });

  it("com aulas, o percentual vem com vírgula, igual ao Painel", async () => {
    vi.mocked(obterMinhaFrequencia).mockResolvedValueOnce({
      departamentoId: 7, nomeDepartamento: "Jovens",
      dataInicio: "2026-08-16T15:00:00Z", dataFim: "2026-11-14T15:00:00Z",
      totalAulas: 3, presentes: 2, ausentesMarcados: 1, naoRegistrado: 0, percentualPresenca: 66.67,
      aulas: [], aulasPendentes: [],
    } as any);
    const { wrapper } = await montar("/departamentos/7/minha-frequencia");

    const card = wrapper.findAll(".card-indicador").find((c) => c.text().includes("Frequência"))!;
    expect(card.text()).toContain("66,67%");
    expect(wrapper.text()).not.toContain("66.67%");
    wrapper.unmount();
  });
});

// Revisão de usabilidade (13/12/2026), MF1 e MF2 (decisão B): na tela do aluno, "chamada
// fechada" no lugar de "consolidada", o período numa frase e as chamadas abertas com o
// texto do aluno.
describe("PaginaMinhaFrequencia — textos do aluno", () => {
  it("período numa frase, cartões e lista de chamadas abertas sem 'consolidada'", async () => {
    vi.mocked(obterMinhaFrequencia).mockResolvedValueOnce({
      departamentoId: 7, nomeDepartamento: "Jovens",
      dataInicio: "2026-08-16T15:00:00Z", dataFim: "2026-11-14T15:00:00Z",
      totalAulas: 1, presentes: 1, ausentesMarcados: 0, naoRegistrado: 0, percentualPresenca: 100,
      aulas: [],
      aulasPendentes: [{ id: 9, data: "2026-11-01T12:00:00Z", departamento: "Jovens", materia: "Atos", professor: "Paula" }],
    } as any);
    const { wrapper } = await montar("/departamentos/7/minha-frequencia");

    expect(wrapper.get('[data-testid="minha-frequencia-periodo"]').text()).toMatch(
      /^Últimos 90 dias \(\d{2}\/\d{2}\/\d{4} a \d{2}\/\d{2}\/\d{4}\)\. Só contam as aulas com chamada fechada\.$/,
    );
    expect(wrapper.text()).toContain("Aulas com chamada fechada");
    expect(wrapper.get('[data-testid="minha-frequencia-legenda"]').text()).toBe("1 presença em 1 aula com chamada fechada.");
    expect(wrapper.get('[data-testid="lista-aulas-pendentes"]').text()).toContain("Chamadas ainda abertas (1)");
    expect(wrapper.text()).toContain("Estas aulas ainda não contam na sua frequência.");
    expect(wrapper.text()).toContain("Ainda não há aulas com a chamada fechada neste período.");
    expect(wrapper.text().toLowerCase()).not.toContain("consolidad");
    wrapper.unmount();
  });
});

