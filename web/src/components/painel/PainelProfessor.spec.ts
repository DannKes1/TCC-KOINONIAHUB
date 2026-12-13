import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import PrimeVue from "primevue/config";
import Tooltip from "primevue/tooltip";
import { ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import PainelProfessor from "./PainelProfessor.vue";
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import type { AulaVM } from "../../aplicacao/modelos/dtos";
import { listarAulasPorDepartamento } from "../../aplicacao/servicos/aulasServico";
import { listarDepartamentos } from "../../aplicacao/servicos/departamentosServico";
import { listarMinhasTurmas } from "../../aplicacao/servicos/meusDadosServico";
import {
  obterFrequenciaTurma,
  obterPainelAcompanhamento,
} from "../../aplicacao/servicos/relatoriosServico";

// Painel do Professor (RF3; CSU04 passo 3, FE1 e FE2; Grupo 6b): só as turmas ativas em que
// tem atribuição. Chamadas em aberto, alunos para procurar (RF36) e, por turma, matrículas,
// frequência e a última aula Consolidada (RF35), com o período de 90 dias explícito. Hoje
// simulado: 12/12/2026.
const compacta = ref(false);
vi.mock("../../aplicacao/composables/usarTelaCompacta", () => ({
  usarTelaCompacta: () => compacta,
}));

vi.mock("../../aplicacao/servicos/departamentosServico", () => ({ listarDepartamentos: vi.fn() }));
vi.mock("../../aplicacao/servicos/aulasServico", () => ({ listarAulasPorDepartamento: vi.fn() }));
vi.mock("../../aplicacao/servicos/meusDadosServico", () => ({ listarMinhasTurmas: vi.fn() }));
vi.mock("../../aplicacao/servicos/relatoriosServico", () => ({
  obterFrequenciaTurma: vi.fn(),
  obterPainelAcompanhamento: vi.fn(),
}));

function aula(
  id: number,
  departamentoId: number,
  data: string,
  situacao: AulaVM["situacao"],
  extra: Partial<AulaVM> = {},
): AulaVM {
  return {
    id,
    data,
    tema: "Tema",
    conteudo: null,
    situacao,
    pendenteFechamento: false,
    possuiPresencas: false,
    quantidadeVisitantes: 0,
    materiaId: departamentoId,
    nomeMateria: departamentoId === 5 ? "Parábolas" : "Êxodo",
    departamentoId,
    nomeDepartamento: departamentoId === 5 ? "Crianças" : departamentoId === 7 ? "Juniores" : "Adultos",
    professorId: 3,
    nomeProfessor: "Professor",
    criadoEm: data,
    ...extra,
  };
}

// Turmas: Adultos (8, sem aula Consolidada), Crianças (5, Professor), Juniores (7, Auxiliar)
// e uma inativa (9), que não entra.
const aulasPorTurma: Record<number, AulaVM[]> = {
  5: [
    aula(53, 5, "2026-12-13T13:00:00Z", "EmAberto", { tema: null }),
    aula(52, 5, "2026-12-06T13:00:00Z", "Consolidada", { quantidadeVisitantes: 1 }),
    aula(51, 5, "2026-11-29T13:00:00Z", "EmAberto", { pendenteFechamento: true }),
  ],
  7: [
    aula(72, 7, "2026-12-10T13:00:00Z", "EmAberto", { pendenteFechamento: true, tema: "  " }),
    aula(71, 7, "2026-12-06T13:00:00Z", "Consolidada"),
  ],
  8: [],
};

function aulaFreq(aulaId: number, data: string, presentes: number, ausentesMarcados = 0) {
  return { aulaId, data, tema: null, totalAlunos: presentes + ausentesMarcados, presentes, ausentesMarcados, naoRegistrado: 0, percentualPresenca: 0 };
}

function frequencia(departamentoId: number) {
  const base = {
    departamentoId, nomeDepartamento: "", dataInicio: "", dataFim: "", totalAlunos: 0,
    totalPresentes: 0, totalAusentesMarcados: 0, totalNaoRegistrado: 0, alunos: [], aulasPendentes: [],
  };
  if (departamentoId === 5) {
    // Da mais recente para a mais antiga, como a API devolve.
    return { ...base, totalAulas: 5, percentualPresencaGeral: 82.5, aulas: [
      aulaFreq(52, "2026-12-06T13:00:00Z", 15, 4),
      aulaFreq(50, "2026-11-22T13:00:00Z", 13),
      aulaFreq(49, "2026-11-15T13:00:00Z", 16),
      aulaFreq(48, "2026-11-08T13:00:00Z", 14),
      aulaFreq(47, "2026-11-01T13:00:00Z", 11),
    ] };
  }
  if (departamentoId === 7) {
    return { ...base, totalAulas: 1, percentualPresencaGeral: 88, aulas: [aulaFreq(71, "2026-12-06T13:00:00Z", 12, 2)] };
  }
  return { ...base, totalAulas: 0, percentualPresencaGeral: 0, aulas: [] };
}

function aluno(
  pessoaId: number,
  nomeAluno: string,
  classificacao: "Atencao" | "Critico",
  faltasConsecutivas: number,
  presentes: number,
  faltasTotais: number,
  dataUltimaPresenca: string | null,
) {
  const percentualPresenca = Math.round((presentes / (presentes + faltasTotais)) * 10000) / 100;
  return { matriculaId: pessoaId, pessoaId, nomeAluno, totalAulas: 9, presentes, faltasTotais, percentualPresenca, faltasConsecutivas, dataUltimaPresenca, classificacao, motivos: [] };
}

let alunosPorTurma: Record<number, ReturnType<typeof aluno>[]>;

function acompanhamento(departamentoId: number) {
  return {
    departamentoId, nomeDepartamento: "", dataInicio: "", dataFim: "", totalAulas: 0,
    totalAlunos: { 5: 19, 7: 14, 8: 3 }[departamentoId] ?? 0,
    limiarAtencao: 75, limiarCritico: 50, faltasConsecutivasCritico: 3, totalCritico: 0, totalAtencao: 0,
    alunos: alunosPorTurma[departamentoId] ?? [], aulasPendentes: [],
  };
}

async function montar(pessoaId: number | null = 1) {
  const pinia = createPinia();
  setActivePinia(pinia);
  usarAutenticacaoStore().entrar({
    ExpiraEm: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    UsuarioId: 1,
    EmailUsuario: "professor@teste.com",
    Perfil: "Professor",
    IgrejaId: 1,
    PessoaId: pessoaId,
  });

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:pathMatch(.*)*", component: { template: "<div />" } }],
  });
  await router.push("/");
  await router.isReady();
  const wrapper = mount(PainelProfessor, {
    attachTo: document.body,
    global: { plugins: [pinia, router, PrimeVue], directives: { tooltip: Tooltip } },
  });
  await flushPromises();
  return { wrapper, router };
}

function botao(wrapper: ReturnType<typeof mount>, texto: string) {
  return wrapper.findAll("button").find((b) => b.text().includes(texto))!;
}

describe("PainelProfessor — chamadas, alunos para procurar e turmas (Grupo 6b)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    localStorage.clear();
    compacta.value = false;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 12, 15, 0, 0));

    alunosPorTurma = {
      5: [
        aluno(11, "Aluno Exemplo 2", "Atencao", 1, 5, 4, "2026-11-22T13:00:00Z"),
        aluno(12, "Aluno Exemplo 1", "Critico", 3, 6, 3, "2026-11-08T13:00:00Z"),
      ],
      7: [
        aluno(14, "Aluno Exemplo 4", "Critico", 0, 4, 6, "2026-12-06T13:00:00Z"),
        aluno(13, "Aluno Exemplo 3", "Atencao", 2, 8, 2, "2026-11-15T13:00:00Z"),
      ],
    };
    vi.mocked(listarDepartamentos).mockReset().mockResolvedValue([
      { id: 7, nome: "Juniores", tipo: "EBD", ativo: true },
      { id: 5, nome: "Crianças", tipo: "EBD", ativo: true },
      { id: 8, nome: "Adultos", tipo: "EBD", ativo: true },
      { id: 9, nome: "Antiga", tipo: "EBD", ativo: false },
    ] as never);
    vi.mocked(listarMinhasTurmas).mockReset().mockResolvedValue([
      { departamentoId: 5, nome: "Crianças", tipo: "EBD", ativo: true, vinculo: "Professor", matriculado: false, responsavel: null },
      { departamentoId: 7, nome: "Juniores", tipo: "EBD", ativo: true, vinculo: "Auxiliar", matriculado: true, responsavel: null },
    ]);
    vi.mocked(listarAulasPorDepartamento).mockReset().mockImplementation(async (id: number) => aulasPorTurma[id] ?? []);
    vi.mocked(obterFrequenciaTurma).mockReset().mockImplementation(async (p) => frequencia(p.departamentoId) as never);
    vi.mocked(obterPainelAcompanhamento).mockReset().mockImplementation(async (p) => acompanhamento(p.departamentoId) as never);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("consulta as rotas dos relatórios de cada turma ativa com os últimos 90 dias explícitos", async () => {
    const { wrapper } = await montar();

    const periodo = { dataInicio: "2026-09-13", dataFim: "2026-12-12" };
    for (const id of [5, 7, 8]) {
      expect(obterFrequenciaTurma).toHaveBeenCalledWith({ departamentoId: id, ...periodo });
      expect(obterPainelAcompanhamento).toHaveBeenCalledWith({ departamentoId: id, ...periodo });
      expect(listarAulasPorDepartamento).toHaveBeenCalledWith(id);
    }
    expect(obterFrequenciaTurma).toHaveBeenCalledTimes(3);
    expect(listarAulasPorDepartamento).not.toHaveBeenCalledWith(9);
    expect(wrapper.text()).not.toContain("Antiga");
    wrapper.unmount();
  });

  it("visão rápida: três cartões, turmas, aulas em aberto com as pendentes e alunos para procurar", async () => {
    const { wrapper } = await montar();

    const visao = wrapper.get('[data-testid="painel-professor-visao-rapida"]');
    expect(visao.findAll(".stat-card")).toHaveLength(3);
    expect(visao.text()).not.toContain("Total de aulas");

    const valor = (id: string) => wrapper.get(`[data-testid="${id}"] .stat-card-valor`).text().replace(/\s+/g, " ");
    const rotulo = (id: string) => wrapper.get(`[data-testid="${id}"] .stat-card-label`).text();
    expect(rotulo("painel-professor-total-turmas")).toBe("Turmas");
    expect(valor("painel-professor-total-turmas")).toBe("3");
    expect(rotulo("painel-professor-total-em-aberto")).toBe("Aulas em aberto");
    expect(valor("painel-professor-total-em-aberto")).toBe("3 · 2 pendentes");
    expect(rotulo("painel-professor-total-procurar")).toBe("Alunos para procurar");
    expect(valor("painel-professor-total-procurar")).toBe("4");
    // No desktop, os textos de apoio explicam o pendente e a contagem por turma.
    expect(wrapper.get('[data-testid="painel-professor-total-procurar"]').text()).toContain(
      "Quem está em duas turmas aparece em cada uma.",
    );
    expect(wrapper.get('[data-testid="painel-professor-total-em-aberto"] .stat-card-label').classes()).not.toContain(
      "painel-rotulo-compacto",
    );
    wrapper.unmount();
  });

  it("visão rápida no celular: rótulos em letra normal e sem textos de apoio", async () => {
    compacta.value = true;
    const { wrapper } = await montar();

    const visao = wrapper.get('[data-testid="painel-professor-visao-rapida"]');
    expect(visao.classes()).toContain("painel-visao-compacta");
    for (const rotulo of visao.findAll(".stat-card-label")) {
      expect(rotulo.classes()).toContain("painel-rotulo-compacto");
    }
    expect(visao.find(".painel-apoio").exists()).toBe(false);
    expect(wrapper.get('[data-testid="painel-professor-total-em-aberto"] .stat-card-valor').text().replace(/\s+/g, " ")).toBe("3 · 2 pendentes");
    wrapper.unmount();
  });

  it("sem aula pendente de fechamento, o cartão mostra só o total em aberto", async () => {
    vi.mocked(listarAulasPorDepartamento).mockImplementation(async (id: number) =>
      (aulasPorTurma[id] ?? []).map((a) => ({ ...a, pendenteFechamento: false })),
    );
    const { wrapper } = await montar();

    expect(wrapper.get('[data-testid="painel-professor-total-em-aberto"] .stat-card-valor').text()).toBe("3");
    expect(wrapper.find('[data-testid="painel-professor-total-pendentes"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("chamadas no desktop: da mais antiga para a mais nova, com o selo sem tema e Fazer chamada", async () => {
    const { wrapper, router } = await montar();

    const linhas = wrapper.get('[data-testid="painel-professor-chamadas"]').findAll("tbody tr");
    expect(linhas.map((l) => l.text().slice(0, 10))).toEqual(["29/11/2026", "10/12/2026", "13/12/2026"]);
    expect(linhas[0]!.find('[data-testid="tag-sem-tema"]').exists()).toBe(false);
    // Tema só com espaços também conta como sem tema.
    expect(linhas[1]!.find('[data-testid="tag-sem-tema"]').exists()).toBe(true);
    expect(linhas[2]!.find('[data-testid="tag-sem-tema"]').exists()).toBe(true);

    await linhas[0]!.get('[data-testid="painel-fazer-chamada"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/aulas/51/chamada");
    wrapper.unmount();
  });

  // O crítico por frequência, sem falta seguida (Exemplo 4), vem antes do aluno em atenção
  // com duas faltas seguidas (Exemplo 3).
  it("para procurar: críticos primeiro, depois mais faltas seguidas, com o motivo em palavras e a última presença", async () => {
    const { wrapper } = await montar();

    const itens = wrapper.findAll('[data-testid="painel-professor-aluno"]');
    expect(itens.map((i) => i.find("strong").text())).toEqual([
      "Aluno Exemplo 1",
      "Aluno Exemplo 4",
      "Aluno Exemplo 3",
      "Aluno Exemplo 2",
    ]);
    expect(itens[0]!.text()).toContain("Crianças");
    expect(itens[0]!.text()).toContain("crítico");
    expect(itens[0]!.text()).toContain("Faltou as 3 últimas aulas · última presença em 08/11/2026");
    expect(itens[1]!.text()).toContain("crítico");
    expect(itens[1]!.text()).toContain("Veio a 4 de 10 aulas · última presença em 06/12/2026");
    expect(itens[2]!.text()).toContain("Faltou as 2 últimas aulas · última presença em 15/11/2026");
    expect(itens[2]!.text()).not.toContain("crítico");
    expect(itens[3]!.text()).toContain("Veio a 5 de 9 aulas · última presença em 22/11/2026");
    wrapper.unmount();
  });

  it("aluno sem presença no período e lista longa: cinco por vez, com Mostrar mais", async () => {
    alunosPorTurma = {
      5: Array.from({ length: 7 }, (_, i) => aluno(20 + i, `Aluno ${i + 1}`, "Atencao", 0, 0, 1 + i, null)),
    };
    const { wrapper } = await montar();

    expect(wrapper.findAll('[data-testid="painel-professor-aluno"]')).toHaveLength(5);
    expect(wrapper.get('[data-testid="painel-professor-aluno"]').text()).toContain("Veio a 0 de 1 aula · sem presença nos últimos 90 dias");
    await botao(wrapper, "Mostrar mais (2 restantes)").trigger("click");
    expect(wrapper.findAll('[data-testid="painel-professor-aluno"]')).toHaveLength(7);
    wrapper.unmount();
  });

  it("com um aluno além dos cinco, o botão fica no singular", async () => {
    alunosPorTurma = {
      5: Array.from({ length: 6 }, (_, i) => aluno(20 + i, `Aluno ${i + 1}`, "Atencao", 0, 0, 1 + i, null)),
    };
    const { wrapper } = await montar();

    // Texto exato: "1 restante" também está contido em "1 restantes".
    const mostrarMais = wrapper.findAll("button").find((b) => b.text().startsWith("Mostrar mais"))!;
    expect(mostrarMais.text()).toBe("Mostrar mais (1 restante)");
    await mostrarMais.trigger("click");
    expect(wrapper.findAll('[data-testid="painel-professor-aluno"]')).toHaveLength(6);
    wrapper.unmount();
  });

  it("o link de cada turma abre o Acompanhamento com o mesmo período do Painel", async () => {
    const { wrapper, router } = await montar();

    const links = wrapper.findAll('[data-testid="painel-professor-ver-acompanhamento"]');
    expect(links.map((l) => l.text())).toEqual([
      "Ver o Acompanhamento da turma Crianças",
      "Ver o Acompanhamento da turma Juniores",
    ]);
    await links[1]!.trigger("click");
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

  it("turmas no desktop: função, matrículas, frequência como nos Relatórios, última aula Consolidada e presentes recentes", async () => {
    const { wrapper, router } = await montar();

    const linhas = wrapper.get('[data-testid="painel-professor-turmas"]').findAll("tbody tr");
    expect(linhas.map((l) => l.findAll("td")[0]!.text())).toEqual(["Adultos", "Crianças Professor", "Juniores Auxiliar"]);

    // Colunas: Turma, Matrículas, Frequência, Última aula Consolidada, Presentes, Ação.
    const adultos = linhas[0]!.findAll("td");
    expect(adultos[1]!.text()).toBe("3");
    expect(adultos[2]!.text()).toBe("—");
    expect(adultos[3]!.text()).toBe("—");
    expect(adultos[4]!.text()).toBe("—");

    const criancas = linhas[1]!.findAll("td");
    expect(criancas[1]!.text()).toBe("19");
    expect(criancas[2]!.text()).toBe("82,5%");
    expect(criancas[3]!.text()).toBe("06/12/2026: 15 presentes · 4 ausentes · 1 visitante");
    // As quatro mais recentes, da mais antiga para a mais recente.
    expect(criancas[4]!.text()).toBe("14 · 16 · 13 · 15");

    const juniores = linhas[2]!.findAll("td");
    expect(juniores[3]!.text()).toBe("06/12/2026: 12 presentes · 2 ausentes");

    expect(wrapper.get('[data-testid="painel-professor-legenda"]').text()).toContain(
      "limiares padrão: 75%, 50% e 3 faltas seguidas",
    );
    await linhas[1]!.get('[data-testid="painel-abrir-turma"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/departamentos/5");
    wrapper.unmount();
  });

  it("celular: chamadas só com Pendente e sem tema, e cartões de turma com as linhas da última aula", async () => {
    compacta.value = true;
    const { wrapper } = await montar();

    const chamadas = wrapper.findAll('[data-testid="painel-professor-chamada"]');
    expect(chamadas).toHaveLength(3);
    expect(chamadas[0]!.find('[data-testid="tag-pendente"]').exists()).toBe(true);
    expect(chamadas[0]!.find('[data-testid="tag-sem-tema"]').exists()).toBe(false);
    expect(chamadas[2]!.find('[data-testid="tag-pendente"]').exists()).toBe(false);
    expect(chamadas[2]!.find('[data-testid="tag-sem-tema"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="painel-professor-chamadas"]').text()).not.toContain("Em aberto");

    const turmas = wrapper.findAll('[data-testid="painel-professor-turma"]');
    expect(turmas[0]!.text()).toContain("sem aula Consolidada");
    expect(turmas[1]!.text()).toContain("19 matrículas · 82,5% de frequência");
    expect(turmas[1]!.text()).toContain("Última aula Consolidada (06/12/2026): 15 presentes · 4 ausentes · 1 visitante");
    expect(turmas[1]!.text()).toContain("Presentes nas últimas aulas: 14 · 16 · 13 · 15");
    // Com uma aula só, a linha de presentes recentes não aparece.
    expect(turmas[2]!.text()).not.toContain("Presentes nas últimas aulas");
    expect(wrapper.find("table").exists()).toBe(false);
    wrapper.unmount();
  });

  it("o Painel do Professor não tem o bloco Turmas em que sou aluno(a)", async () => {
    const { wrapper } = await montar();

    expect(wrapper.text()).not.toContain("Turmas em que sou aluno(a)");
    expect(wrapper.find('[data-testid="painel-turmas-como-aluno"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("se a lista das funções falha, o painel aparece sem as etiquetas e sem erro", async () => {
    vi.mocked(listarMinhasTurmas).mockRejectedValue(new Error("falha de rede"));
    const { wrapper } = await montar();

    const linhas = wrapper.get('[data-testid="painel-professor-turmas"]').findAll("tbody tr");
    expect(linhas[1]!.findAll("td")[0]!.text()).toBe("Crianças");
    expect(wrapper.text()).not.toContain("Não foi possível carregar o painel.");
    wrapper.unmount();
  });

  it("sem turma atribuída, o aviso no lugar dos blocos", async () => {
    vi.mocked(listarDepartamentos).mockResolvedValue([]);
    const { wrapper } = await montar();

    expect(wrapper.get('[data-testid="painel-professor-sem-turmas"]').text()).toBe("Você ainda não tem turmas atribuídas.");
    expect(wrapper.find('[data-testid="painel-professor-chamadas"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("FE1: falha na carga mostra a mensagem com Recarregar e nenhum número", async () => {
    vi.mocked(obterPainelAcompanhamento).mockRejectedValue(new Error("Network Error"));
    const { wrapper } = await montar();

    expect(wrapper.text()).toContain("Não foi possível carregar o painel. Use Recarregar.");
    expect(wrapper.text()).not.toContain("Network Error");
    expect(wrapper.find('[data-testid="painel-professor"]').exists()).toBe(false);

    vi.mocked(obterPainelAcompanhamento).mockImplementation(async (p) => acompanhamento(p.departamentoId) as never);
    await botao(wrapper, "Recarregar").trigger("click");
    await flushPromises();
    expect(wrapper.find('[data-testid="painel-professor"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain("Não foi possível carregar o painel.");
    wrapper.unmount();
  });

  it("FE2: conta sem pessoa vinculada recebe a orientação e nada é consultado", async () => {
    const { wrapper } = await montar(null);

    expect(wrapper.text()).toContain("Seu usuário não está vinculado a uma pessoa. Procure o administrador.");
    expect(listarDepartamentos).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="painel-professor"]').exists()).toBe(false);
    wrapper.unmount();
  });

  // Durante a carga o Recarregar fica desabilitado; a recarga dupla vem pela função exposta
  // (a mesma que o botão chama).
  it("numa recarga sobre outra, a resposta antiga é descartada", async () => {
    const { wrapper } = await montar();
    const carregar = (wrapper.vm as unknown as { carregar: () => Promise<void> }).carregar;

    let responderAntiga!: (v: never) => void;
    vi.mocked(listarDepartamentos).mockImplementationOnce(() => new Promise((r) => (responderAntiga = r)));
    void carregar();
    await flushPromises();

    vi.mocked(listarDepartamentos).mockResolvedValueOnce([]);
    await carregar();
    await flushPromises();
    responderAntiga([{ id: 5, nome: "Crianças", tipo: "EBD", ativo: true }] as never);
    await flushPromises();

    expect(wrapper.find('[data-testid="painel-professor-sem-turmas"]').exists()).toBe(true);
    wrapper.unmount();
  });
});
