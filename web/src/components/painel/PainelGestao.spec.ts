import { flushPromises, mount } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import Tooltip from "primevue/tooltip";
import { ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import PainelGestao from "./PainelGestao.vue";
import { obterPainelGestao, type PainelGestaoVM } from "../../aplicacao/servicos/relatoriosServico";

// Painel da gestão (RF3; RNFs 3.4 a 3.6; CSU04 passo 3, FA1 e FE1; Grupo 6a): uma leitura só
// (obterPainelGestao), visão rápida, último dia com aulas Consolidadas, resumo por turma dos
// últimos 90 dias e as chamadas da gestão que também dá aula. Links com o mesmo período.
const compacta = ref(false);
vi.mock("../../aplicacao/composables/usarTelaCompacta", () => ({
  usarTelaCompacta: () => compacta,
}));

vi.mock("../../aplicacao/servicos/relatoriosServico", () => ({
  obterPainelGestao: vi.fn(),
}));

function painel(parcial: Partial<PainelGestaoVM> = {}): PainelGestaoVM {
  return {
    dataInicio: "2026-09-13",
    dataFim: "2026-12-12",
    limiarAtencao: 75,
    limiarCritico: 50,
    faltasConsecutivasCritico: 3,
    turmasAtivas: 2,
    alunosMatriculados: 41,
    alunosEmAtencao: 5,
    alunosCriticos: 2,
    aulasEmAberto: 3,
    aulasPendentesFechamento: 1,
    aulasPendentes: [
      { id: 90, data: "2026-11-29T13:00:00Z", materia: "Gênesis", professor: "Prof. Exemplo", departamentoId: 7, departamento: "Jovens" },
    ],
    ultimoDia: { data: "2026-12-06", presentes: 88, ausentes: 16, visitantes: 7, turmasEmAberto: 1 },
    chamadasPendentes: [],
    turmas: [
      {
        departamentoId: 7, nome: "Jovens", matriculas: 25, aulasConsolidadas: 12, frequencia: 80.25,
        emAtencao: 4, criticos: 2, aulasEmAberto: 2, aulasPendentesFechamento: 1,
      },
      {
        departamentoId: 8, nome: "Novos membros", matriculas: 10, aulasConsolidadas: 0, frequencia: null,
        emAtencao: 0, criticos: 0, aulasEmAberto: 1, aulasPendentesFechamento: 0,
      },
    ],
    ...parcial,
  };
}

async function montar() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:pathMatch(.*)*", component: { template: "<div />" } }],
  });
  await router.push("/");
  await router.isReady();
  const wrapper = mount(PainelGestao, {
    attachTo: document.body,
    global: { plugins: [router, PrimeVue], directives: { tooltip: Tooltip } },
  });
  await flushPromises();
  return { wrapper, router };
}

function botao(wrapper: ReturnType<typeof mount>, texto: string) {
  return wrapper.findAll("button").find((b) => b.text().includes(texto))!;
}

describe("PainelGestao — visão de gestão numa única leitura (Grupo 6a)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    compacta.value = false;
    vi.mocked(obterPainelGestao).mockReset();
    vi.mocked(obterPainelGestao).mockResolvedValue(painel());
  });

  it("visão rápida: turmas, alunos (pessoas), em atenção com críticos e aulas em aberto com as pendentes", async () => {
    const { wrapper } = await montar();

    expect(obterPainelGestao).toHaveBeenCalledTimes(1);
    expect(wrapper.get('[data-testid="painel-gestao-turmas-ativas"]').text()).toContain("2");
    const alunos = wrapper.get('[data-testid="painel-gestao-alunos"]').text();
    expect(alunos).toContain("41");
    expect(alunos).toContain("Quem está em duas turmas conta uma vez.");
    const atencao = wrapper.get('[data-testid="painel-gestao-em-atencao"]').text();
    expect(atencao).toContain("5");
    expect(atencao).toContain("2 críticos");
    expect(atencao).toContain("Últimos 90 dias");
    const aulas = wrapper.get('[data-testid="painel-gestao-aulas-em-aberto"]').text();
    expect(aulas).toContain("3");
    expect(aulas).not.toContain("pendente");
    // As pendentes ficam numa faixa de largura total abaixo da grade (opção 2).
    expect(wrapper.get('[data-testid="painel-gestao-faixa-pendentes"]').text()).toContain("1 pendente de fechamento");
    wrapper.unmount();
  });

  it("resumo por turma: matrículas, frequência como nos Relatórios, \"—\" sem aula, em atenção e em aberto", async () => {
    const { wrapper } = await montar();

    const linhas = wrapper.get('[data-testid="painel-gestao-tabelas"]').findAll("tbody tr");
    expect(linhas).toHaveLength(2);
    expect(linhas[0]!.text()).toContain("Jovens");
    expect(linhas[0]!.text()).toContain("25");
    expect(linhas[0]!.text()).toContain("80,3%");
    expect(linhas[0]!.text()).toContain("4 · 2 críticos");
    expect(linhas[0]!.text()).toContain("2 · 1 pendente");
    expect(linhas[1]!.text()).toContain("Novos membros");
    // Colunas: Turma, Matrículas, Frequência, Em atenção, Em aberto.
    const celulas = linhas[1]!.findAll("td");
    expect(celulas[2]!.text()).toBe("—");
    expect(celulas[3]!.text()).toBe("—");
    const legenda = wrapper.get('[data-testid="painel-gestao-legenda"]');
    expect(legenda.text()).toContain("limiares padrão: 75%, 50% e 3 faltas seguidas");
    expect(legenda.classes()).not.toContain("card-tabela-nota");
    wrapper.unmount();
  });

  it("o número em atenção abre o Acompanhamento da turma com o mesmo período do Painel", async () => {
    const { wrapper, router } = await montar();

    await wrapper.get('[data-testid="painel-gestao-turma-atencao"]').trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.path).toBe("/relatorios/ebd");
    expect(router.currentRoute.value.query).toEqual({
      turma: "7",
      aba: "acompanhamento",
      inicio: "2026-09-13",
      fim: "2026-12-12",
    });
    wrapper.unmount();
  });

  it("Ver quais mostra as pendentes (turma · data · professor) e leva às aulas pendentes da turma", async () => {
    const { wrapper, router } = await montar();

    expect(wrapper.find('[data-testid="painel-gestao-lista-pendentes"]').exists()).toBe(false);
    await wrapper.get('[data-testid="painel-gestao-ver-pendentes"]').trigger("click");
    const lista = wrapper.get('[data-testid="painel-gestao-lista-pendentes"]');
    expect(lista.text()).toContain("Jovens");
    expect(lista.text()).toContain("29/11/2026");
    expect(lista.text()).toContain("Prof. Exemplo");

    await botao(wrapper, "Ver aulas da turma").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/departamentos/7/aulas");
    expect(router.currentRoute.value.query).toEqual({ situacao: "pendentes" });
    wrapper.unmount();
  });

  it("último dia com aulas Consolidadas, com as turmas ainda em aberto, e o link para o Resumo do dia", async () => {
    const { wrapper, router } = await montar();

    // Textos sem ponto e vírgula, como no resto do sistema (ajuste de novembro).
    expect(wrapper.text()).not.toContain(";");

    const linha = wrapper.get('[data-testid="painel-gestao-ultimo-dia"]').text();
    expect(linha).toContain("Último dia com aulas Consolidadas (06/12/2026)");
    expect(linha).toContain("88 presentes");
    expect(linha).toContain("16 ausentes");
    expect(linha).toContain("7 visitantes");
    expect(linha).toContain("1 turma ainda em aberto");

    await botao(wrapper, "Ver Resumo do dia").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ aba: "resumo", data: "2026-12-06" });
    wrapper.unmount();

    // Singular quando é um só.
    vi.mocked(obterPainelGestao).mockResolvedValue(painel({
      ultimoDia: { data: "2026-12-06", presentes: 1, ausentes: 1, visitantes: 1, turmasEmAberto: 0 },
    }));
    const umDeCada = await montar();
    const textoUm = umDeCada.wrapper.get('[data-testid="painel-gestao-ultimo-dia"]').text();
    expect(textoUm).toContain("1 presente");
    expect(textoUm).not.toContain("1 presentes");
    expect(textoUm).toContain("1 ausente");
    expect(textoUm).not.toContain("1 ausentes");
    expect(textoUm).toContain("1 visitante");
    expect(textoUm).not.toContain("1 visitantes");
    expect(textoUm).not.toContain("ainda em aberto");
    umDeCada.wrapper.unmount();

    vi.mocked(obterPainelGestao).mockResolvedValue(painel({ ultimoDia: null }));
    const semAula = await montar();
    expect(semAula.wrapper.get('[data-testid="painel-gestao-ultimo-dia"]').text()).toContain("Nenhuma aula Consolidada até hoje.");
    semAula.wrapper.unmount();
  });

  it("gestão que dá aula: Suas chamadas pendentes no início, com a etiqueta Pendente e Fazer chamada (CSU04 FA1)", async () => {
    vi.mocked(obterPainelGestao).mockResolvedValue(painel({
      chamadasPendentes: [
        { aulaId: 21, data: "2026-11-29T13:00:00Z", departamentoId: 7, departamento: "Jovens", materia: "Gênesis", pendenteFechamento: true },
      ],
    }));
    const { wrapper, router } = await montar();

    const bloco = wrapper.get('[data-testid="painel-gestao-minhas-aulas-abertas"]');
    expect(bloco.text()).toContain("Suas chamadas pendentes");
    const ordem = bloco.element.compareDocumentPosition(wrapper.get('[data-testid="painel-gestao-visao-rapida"]').element);
    expect(ordem & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bloco.find('[data-testid="tag-pendente"]').exists()).toBe(true);

    await bloco.get('[data-testid="painel-gestao-fazer-chamada"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/aulas/21/chamada");
    wrapper.unmount();
  });

  it("sem chamadas da própria conta, o bloco não aparece", async () => {
    const { wrapper } = await montar();
    expect(wrapper.find('[data-testid="painel-gestao-minhas-aulas-abertas"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("no celular, o resumo por turma vem em cartões: etiqueta de atenção ao lado do nome e Em aberto só quando houver", async () => {
    compacta.value = true;
    vi.mocked(obterPainelGestao).mockResolvedValue(painel({
      turmas: [
        ...painel().turmas,
        {
          departamentoId: 9, nome: "Casais", matriculas: 1, aulasConsolidadas: 8, frequencia: 90,
          emAtencao: 0, criticos: 0, aulasEmAberto: 0, aulasPendentesFechamento: 0,
        },
        {
          departamentoId: 10, nome: "Adultos", matriculas: 20, aulasConsolidadas: 8, frequencia: 78,
          emAtencao: 3, criticos: 0, aulasEmAberto: 0, aulasPendentesFechamento: 0,
        },
      ],
    }));
    const { wrapper, router } = await montar();

    const resumo = wrapper.get('[data-testid="painel-gestao-tabelas"]');
    expect(resumo.find("table").exists()).toBe(false);
    const cartoes = resumo.findAll('[data-testid="painel-gestao-turma"]');
    expect(cartoes).toHaveLength(4);

    // Jovens: críticos → etiqueta vermelha no cabeçalho, números e Em aberto com a pendente.
    const jovens = cartoes[0]!;
    expect(jovens.find(".cartao-item-chips").text()).toContain("4 em atenção · 2 críticos");
    expect(jovens.find(".painel-etiqueta-critica").exists()).toBe(true);
    expect(jovens.text()).toContain("25 matrículas");
    expect(jovens.text()).toContain("80,3% de frequência");
    expect(jovens.text()).toContain("Em aberto: 2 · 1 pendente");

    // Novos membros: sem aula Consolidada, sem etiqueta.
    expect(cartoes[1]!.find(".cartao-item-chips").exists()).toBe(false);
    expect(cartoes[1]!.text()).toContain("sem aula Consolidada");

    // Casais: 0 em atenção (neutra), singular, sem "Em aberto".
    expect(cartoes[2]!.find(".painel-etiqueta-neutra").text()).toBe("0 em atenção");
    expect(cartoes[2]!.text()).toContain("1 matrícula ·");
    expect(cartoes[2]!.text()).not.toContain("Em aberto");

    // Adultos: em atenção sem críticos → âmbar; o toque abre o Acompanhamento.
    const adultos = cartoes[3]!;
    expect(adultos.find(".painel-etiqueta-atencao").text()).toContain("3 em atenção");
    await adultos.get('[data-testid="painel-gestao-turma-atencao"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query).toMatchObject({ turma: "10", aba: "acompanhamento" });
    wrapper.unmount();
  });

  it("no celular, a visão rápida fica baixa (sem textos de apoio) e a legenda é curta", async () => {
    compacta.value = true;
    const { wrapper } = await montar();

    expect(wrapper.get('[data-testid="painel-gestao-alunos"]').text()).not.toContain("Pessoas com matrícula ativa");
    expect(wrapper.get('[data-testid="painel-gestao-em-atencao"]').text()).not.toContain("Últimos 90 dias");
    expect(wrapper.get('[data-testid="painel-gestao-alunos"] .stat-card-label').classes()).toContain("painel-rotulo-compacto");
    const legenda = wrapper.get('[data-testid="painel-gestao-legenda"]').text();
    expect(legenda).toContain("Alunos matriculados conta cada pessoa uma vez.");
    expect(legenda).not.toContain("limiares");
    expect(wrapper.text()).not.toContain(";");
    wrapper.unmount();
  });

  it("no celular, as chamadas pendentes mostram só a etiqueta Pendente, e a aula que não está pendente fica sem etiqueta", async () => {
    compacta.value = true;
    vi.mocked(obterPainelGestao).mockResolvedValue(painel({
      chamadasPendentes: [
        { aulaId: 21, data: "2026-11-29T13:00:00Z", departamentoId: 7, departamento: "Jovens", materia: "Gênesis", pendenteFechamento: true },
        { aulaId: 22, data: "2026-12-14T13:00:00Z", departamentoId: 7, departamento: "Jovens", materia: "Gênesis", pendenteFechamento: false },
      ],
    }));
    const { wrapper } = await montar();

    const cartoes = wrapper.findAll('[data-testid="painel-gestao-minha-aula-aberta"]');
    expect(cartoes).toHaveLength(2);
    expect(cartoes[0]!.find('[data-testid="tag-pendente"]').exists()).toBe(true);
    expect(cartoes[0]!.find('[data-testid="tag-situacao"]').exists()).toBe(false);
    expect(cartoes[0]!.text()).not.toContain("Em aberto");
    expect(cartoes[1]!.find(".cartao-item-chips").exists()).toBe(false);
    wrapper.unmount();
  });

  it("falha na carga: mensagem e Recarregar, sem números parciais (CSU04 FE1)", async () => {
    vi.mocked(obterPainelGestao).mockRejectedValueOnce(new Error("rede"));
    const { wrapper } = await montar();

    expect(wrapper.text()).toContain("Não foi possível carregar o painel. Use Recarregar.");
    expect(wrapper.find('[data-testid="painel-gestao"]').exists()).toBe(false);

    await botao(wrapper, "Recarregar").trigger("click");
    await flushPromises();
    expect(wrapper.text()).not.toContain("Não foi possível carregar o painel.");
    expect(wrapper.get('[data-testid="painel-gestao-alunos"]').text()).toContain("41");
    wrapper.unmount();
  });
});
