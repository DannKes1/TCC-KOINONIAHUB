import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import PrimeVue from "primevue/config";
import Tooltip from "primevue/tooltip";
import InputNumber from "primevue/inputnumber";
import DataTable from "primevue/datatable";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaRelatoriosEbd from "./PaginaRelatoriosEbd.vue";
import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";
import {
  obterFrequenciaTurma,
  obterPainelAcompanhamento,
  obterRankingFaltas,
} from "../../../aplicacao/servicos/relatoriosServico";

// RF36: os limiares de atenção e crítico e as faltas consecutivas do crítico são
// ajustáveis na tela do Acompanhamento e chegam à API como parâmetros; os padrões
// são os da API (75 %, 50 % e 3).
vi.mock("../../../aplicacao/servicos/departamentosServico", () => ({
  listarDepartamentos: vi.fn(async () => [
    { id: 7, nome: "Jovens", tipo: "EBD", ativo: true, criadoEm: "", atualizadoEm: null },
  ]),
}));

vi.mock("../../../aplicacao/servicos/relatoriosServico", () => ({
  obterFrequenciaTurma: vi.fn(async () => ({
    departamentoId: 7, nomeDepartamento: "Jovens", dataInicio: "", dataFim: "",
    totalAulas: 0, totalAlunos: 0, totalPresentes: 0, totalAusentesMarcados: 0,
    totalNaoRegistrado: 0, percentualPresencaGeral: 0, alunos: [], aulas: [],
    aulasPendentes: [],
  })),
  obterPainelAcompanhamento: vi.fn(async () => ({
    departamentoId: 7, nomeDepartamento: "Jovens", dataInicio: "", dataFim: "",
    totalAulas: 0, totalAlunos: 0, limiarAtencao: 75, limiarCritico: 50,
    faltasConsecutivasCritico: 3, totalCritico: 0, totalAtencao: 0, alunos: [],
    aulasPendentes: [],
  })),
  obterRankingFaltas: vi.fn(async () => ({
    departamentoId: 7, nomeDepartamento: "Jovens", dataInicio: "", dataFim: "", itens: [], aulasPendentes: [],
  })),
  obterResumoDia: vi.fn(async () => null),
}));

let roteadorAtual: ReturnType<typeof createRouter>;

async function montar(perfil = "Admin", endereco = "/relatorios/ebd") {
  const pinia = createPinia();
  setActivePinia(pinia);
  usarAutenticacaoStore().entrar({
    ExpiraEm: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    UsuarioId: 1,
    EmailUsuario: `${perfil.toLowerCase()}@teste.com`,
    Perfil: perfil,
    IgrejaId: 1,
  });

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/relatorios/ebd", component: PaginaRelatoriosEbd }],
  });
  await router.push(endereco);
  roteadorAtual = router;
  await router.isReady();

  const wrapper = mount({ template: "<RouterView />" }, {
    attachTo: document.body,
    global: {
      plugins: [router, pinia, PrimeVue],
      directives: { tooltip: Tooltip },
      // O gráfico (Chart.js) precisa de canvas, que o jsdom não tem.
      stubs: { Chart: true },
    },
  });
  await flushPromises();
  return wrapper;
}

function campoNumerico(wrapper: ReturnType<typeof mount>, inputId: string) {
  const campo = wrapper
    .findAllComponents(InputNumber)
    .find((c) => c.props("inputId") === inputId);
  expect(campo, inputId).toBeDefined();
  return campo!;
}

function ultimaChamada() {
  const chamadas = vi.mocked(obterPainelAcompanhamento).mock.calls;
  return chamadas[chamadas.length - 1]![0];
}

describe("PaginaRelatoriosEbd — limiares do Acompanhamento (RF36)", () => {
  let wrapperAtual: ReturnType<typeof mount> | null = null;

  beforeAll(() => {
    // Dropdown (Select) e Tabs do PrimeVue consultam matchMedia e ResizeObserver.
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false, media: query, onchange: null,
        addListener: vi.fn(), removeListener: vi.fn(),
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      })),
    });
    Object.defineProperty(window, "ResizeObserver", {
      writable: true,
      value: class { observe() {} unobserve() {} disconnect() {} },
    });
  });

  beforeEach(() => {
    localStorage.clear();
    vi.mocked(obterPainelAcompanhamento).mockClear();
  });

  afterEach(() => {
    wrapperAtual?.unmount();
    wrapperAtual = null;
    document.body.innerHTML = "";
  });

  it("a aba Acompanhamento expõe os dois limiares e as faltas seguidas com os padrões da API", async () => {
    const wrapper = await montar();
    wrapperAtual = wrapper;

    await wrapper.get('[role="tab"][aria-label="Acompanhamento"], [role="tab"]:nth-of-type(2)').trigger("click");
    await flushPromises();

    expect(campoNumerico(wrapper, "relatorio-filtro-limiar-atencao").props("modelValue")).toBe(75);
    expect(campoNumerico(wrapper, "relatorio-filtro-limiar-critico").props("modelValue")).toBe(50);
    expect(campoNumerico(wrapper, "relatorio-filtro-faltas-seguidas").props("modelValue")).toBe(3);
    // Corretiva G5: os rótulos dizem a condição de cada campo.
    expect(wrapper.get('[data-testid="relatorio-limiar-atencao-rotulo"]').text()).toBe("Atenção se frequência ≤ (%)");
    expect(wrapper.get('[data-testid="relatorio-limiar-critico-rotulo"]').text()).toBe("Crítico se frequência ≤ (%)");
    expect(wrapper.get('[data-testid="relatorio-faltas-seguidas-rotulo"]').text()).toBe("Crítico se faltas seguidas ≥");

    // Ao abrir a aba, a busca automática já envia os três parâmetros.
    expect(obterPainelAcompanhamento).toHaveBeenCalledTimes(1);
    expect(ultimaChamada()).toMatchObject({
      departamentoId: 7,
      limiarAtencao: 75,
      limiarCritico: 50,
      faltasConsecutivasCritico: 3,
    });
  });

  it("alterar o limiar crítico e buscar envia o novo valor à API", async () => {
    const wrapper = await montar();
    wrapperAtual = wrapper;

    await wrapper.get('[role="tab"][aria-label="Acompanhamento"], [role="tab"]:nth-of-type(2)').trigger("click");
    await flushPromises();

    campoNumerico(wrapper, "relatorio-filtro-limiar-critico").vm.$emit("update:modelValue", 40);
    campoNumerico(wrapper, "relatorio-filtro-limiar-atencao").vm.$emit("update:modelValue", 80);
    await flushPromises();

    const buscar = wrapper.findAll("button").find((b) => b.text().includes("Buscar"));
    expect(buscar).toBeDefined();
    await buscar!.trigger("click");
    await flushPromises();

    expect(obterPainelAcompanhamento).toHaveBeenCalledTimes(2);
    expect(ultimaChamada()).toMatchObject({ limiarAtencao: 80, limiarCritico: 40, faltasConsecutivasCritico: 3 });
  });

  // Ajuste A5: na tabela "Alunos em atenção", os motivos de cada aluno aparecem separados
  // por vírgula (antes, por ponto e vírgula) e, a partir do segundo, com inicial minúscula;
  // o mesmo texto sai na impressão.
  it("os motivos de um aluno em atenção aparecem numa frase, separados por vírgula e com minúscula a partir do segundo", async () => {
    vi.mocked(obterPainelAcompanhamento).mockResolvedValueOnce({
      departamentoId: 7, nomeDepartamento: "Jovens", dataInicio: "", dataFim: "",
      totalAulas: 5, totalAlunos: 1, limiarAtencao: 75, limiarCritico: 50,
      faltasConsecutivasCritico: 3, totalCritico: 1, totalAtencao: 0,
      alunos: [
        {
          matriculaId: 1, pessoaId: 10, nomeAluno: "Ana", classificacao: "Critico",
          percentualPresenca: 40, faltasConsecutivas: 3, dataUltimaPresenca: null,
          motivos: ["3 faltas consecutivas", "Frequência crítica (40%)"],
        },
      ],
      aulasPendentes: [],
    } as never);
    const wrapper = await montar();
    wrapperAtual = wrapper;

    await wrapper.get('[role="tab"][aria-label="Acompanhamento"], [role="tab"]:nth-of-type(2)').trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("3 faltas consecutivas, frequência crítica (40%)");
    expect(wrapper.text()).not.toContain("3 faltas consecutivas;");
  });

  // Corretiva G5: limiares, regra e descrição do relatório só na aba Acompanhamento; turma
  // e período continuam nas outras abas.
  it("limiares, regra e descrição aparecem só na aba Acompanhamento", async () => {
    const wrapper = await montar();
    wrapperAtual = wrapper;
    const SO_NO_ACOMPANHAMENTO = [
      "#relatorio-filtro-limiar-atencao",
      "#relatorio-filtro-limiar-critico",
      "#relatorio-filtro-faltas-seguidas",
      '[data-testid="relatorio-acompanhamento-regra"]',
      '[data-testid="relatorio-acompanhamento-descricao"]',
    ];
    const abas = wrapper.findAll('[role="tab"]');

    for (const indice of [0, 2]) {
      await abas[indice]!.trigger("click");
      await flushPromises();
      for (const seletor of SO_NO_ACOMPANHAMENTO) expect(wrapper.find(seletor).exists(), seletor).toBe(false);
      expect(wrapper.find("#relatorio-filtro-data-inicio").exists()).toBe(true);
    }

    await abas[1]!.trigger("click");
    await flushPromises();
    for (const seletor of SO_NO_ACOMPANHAMENTO) expect(wrapper.find(seletor).exists(), seletor).toBe(true);
    expect(wrapper.get('[data-testid="relatorio-acompanhamento-descricao"]').text()).toBe(
      "Este relatório aponta os alunos que precisam de acompanhamento: para cada aluno com " +
        "matrícula ativa na turma, no período escolhido, calcula a frequência (presenças " +
        "divididas pelas aulas consolidadas em que o aluno tem chamada registrada) e as faltas " +
        "seguidas mais recentes (contadas da última aula consolidada para trás, até a última " +
        "presença), e classifica em Crítico, Atenção ou regular. A lista mostra só Crítico e " +
        "Atenção. Ajuste os limiares conforme o critério da igreja.",
    );
  });

  // Corretiva G5: a regra aplicada fica escrita abaixo dos filtros, com os padrões da API.
  it("mostra a regra do Acompanhamento com os valores padrão", async () => {
    const wrapper = await montar();
    wrapperAtual = wrapper;

    expect(wrapper.find('[data-testid="relatorio-acompanhamento-regra"]').exists()).toBe(false);
    await wrapper.get('[role="tab"][aria-label="Acompanhamento"], [role="tab"]:nth-of-type(2)').trigger("click");
    await flushPromises();

    expect(wrapper.get('[data-testid="relatorio-acompanhamento-regra"]').text()).toBe(
      "Atenção: frequência igual ou abaixo de 75 % ou 2 faltas seguidas (número fixo). " +
        "Crítico: frequência igual ou abaixo de 50 % ou 3 faltas seguidas.",
    );
  });

  // Corretiva G5: o texto acompanha os valores digitados e os ajustes da API (crítico acima
  // da atenção vale a atenção; com 2 faltas seguidas no crítico, a atenção fica só com a
  // frequência).
  it("o texto da regra acompanha os valores digitados e os ajustes da API", async () => {
    const wrapper = await montar();
    wrapperAtual = wrapper;

    await wrapper.get('[role="tab"][aria-label="Acompanhamento"], [role="tab"]:nth-of-type(2)').trigger("click");
    await flushPromises();

    campoNumerico(wrapper, "relatorio-filtro-limiar-atencao").vm.$emit("update:modelValue", 80);
    campoNumerico(wrapper, "relatorio-filtro-limiar-critico").vm.$emit("update:modelValue", 60.5);
    campoNumerico(wrapper, "relatorio-filtro-faltas-seguidas").vm.$emit("update:modelValue", 4);
    await flushPromises();
    expect(wrapper.get('[data-testid="relatorio-acompanhamento-regra"]').text()).toBe(
      "Atenção: frequência igual ou abaixo de 80 % ou 2 faltas seguidas (número fixo). " +
        "Crítico: frequência igual ou abaixo de 60,5 % ou 4 faltas seguidas.",
    );

    campoNumerico(wrapper, "relatorio-filtro-limiar-critico").vm.$emit("update:modelValue", 90);
    campoNumerico(wrapper, "relatorio-filtro-faltas-seguidas").vm.$emit("update:modelValue", 2);
    await flushPromises();
    expect(wrapper.get('[data-testid="relatorio-acompanhamento-regra"]').text()).toBe(
      "Atenção: frequência igual ou abaixo de 80 %. " +
        "Crítico: frequência igual ou abaixo de 80 % ou 2 faltas seguidas.",
    );
  });

  it("o subtítulo cita o resumo do dia só para a gestão (ajuste D4)", async () => {
    const gestao = await montar("Admin");
    expect(gestao.get(".page-header-subtitulo").text()).toBe(
      "Frequência da turma, acompanhamento, ranking de faltas e resumo do dia",
    );
    gestao.unmount();

    const professor = await montar("Professor");
    expect(professor.get(".page-header-subtitulo").text()).toBe(
      "Frequência da turma, acompanhamento e ranking de faltas",
    );
    professor.unmount();
  });
});

// RF35 / RF37: quem saiu da turma no período ou depois continua na frequência da turma e no
// ranking de faltas, com a data de saída ao lado do nome; quem tem matrícula ativa, sem ela.
// O CSV leva a mesma indicação numa coluna "Saída" que só existe na exportação.
function tabelaExportada(wrapper: ReturnType<typeof mount>, arquivo: string) {
  const tabela = wrapper
    .findAllComponents(DataTable)
    .find((t) => String(t.props("exportFilename") ?? "").includes(arquivo));
  expect(tabela, `tabela ${arquivo}`).toBeDefined();
  return tabela!;
}

function csvDaTabela(wrapper: ReturnType<typeof mount>, arquivo: string): string {
  return (tabelaExportada(wrapper, arquivo).vm as unknown as { generateCSV: () => string }).generateCSV();
}

function cabecalhosVisiveis(wrapper: ReturnType<typeof mount>, arquivo: string): string[] {
  return tabelaExportada(wrapper, arquivo).findAll("thead th").map((th) => th.text().trim());
}
describe("PaginaRelatoriosEbd — quem saiu da turma (RF35, RF37)", () => {
  const saida = new Date(2026, 8, 9, 15, 0).toISOString();
  const alunos = [
    { matriculaId: 1, pessoaId: 10, nomeAluno: "Ana", matriculaAtiva: true, dataSaida: null,
      totalAulas: 2, presentes: 2, ausentesMarcados: 0, naoRegistrado: 0, faltasTotais: 0, percentualPresenca: 100 },
    { matriculaId: 2, pessoaId: 11, nomeAluno: "Bruno", matriculaAtiva: false, dataSaida: saida,
      totalAulas: 1, presentes: 0, ausentesMarcados: 1, naoRegistrado: 0, faltasTotais: 1, percentualPresenca: 0 },
  ];

  beforeAll(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false, media: query, onchange: null,
        addListener: vi.fn(), removeListener: vi.fn(),
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      })),
    });
    Object.defineProperty(window, "ResizeObserver", {
      writable: true,
      value: class { observe() {} unobserve() {} disconnect() {} },
    });
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("frequência da turma: a tag de saída aparece só para quem saiu", async () => {
    vi.mocked(obterFrequenciaTurma).mockResolvedValue({
      departamentoId: 7, nomeDepartamento: "Jovens", dataInicio: "", dataFim: "",
      totalAulas: 2, totalAlunos: 2, totalPresentes: 2, totalAusentesMarcados: 1,
      totalNaoRegistrado: 0, percentualPresencaGeral: 66.67, alunos, aulas: [],
      aulasPendentes: [],
    } as any);

    const wrapper = await montar();

    const tags = wrapper.findAll('[data-testid="frequencia-aluno-saida"]');
    expect(tags).toHaveLength(1);
    expect(tags[0]!.text()).toBe("Saiu em 09/09/2026");
    expect(tags[0]!.element.closest("tr")!.textContent).toContain("Bruno");

    // CSV: coluna "Saída" logo depois de "Aluno", só na exportação (não aparece na tabela).
    const csv = csvDaTabela(wrapper, "frequencia-alunos");
    expect(csv).toContain('"Aluno","Saída"');
    expect(csv).toContain('"Ana",""');
    expect(csv).toContain('"Bruno","Saiu em 09/09/2026"');
    expect(cabecalhosVisiveis(wrapper, "frequencia-alunos")).not.toContain("Saída");
    wrapper.unmount();
  });

  it("ranking de faltas: quem saiu aparece com a data de saída", async () => {
    vi.mocked(obterRankingFaltas).mockResolvedValue({
      departamentoId: 7, nomeDepartamento: "Jovens", dataInicio: "", dataFim: "",
      itens: [alunos[1]], aulasPendentes: [],
    } as any);

    const wrapper = await montar();
    await wrapper.get('[role="tab"]:nth-of-type(3)').trigger("click");
    await flushPromises();

    const tag = wrapper.get('[data-testid="ranking-aluno-saida"]');
    expect(tag.text()).toBe("Saiu em 09/09/2026");
    expect(tag.element.closest("tr")!.textContent).toContain("Bruno");

    const csv = csvDaTabela(wrapper, "ranking-faltas");
    expect(csv).toContain('"Aluno","Saída"');
    expect(csv).toContain('"Bruno","Saiu em 09/09/2026"');
    expect(cabecalhosVisiveis(wrapper, "ranking-faltas")).not.toContain("Saída");
    wrapper.unmount();
  });

  it("frequência da turma: aluno sem aulas no período tem traço no lugar de 0%, na tela e no CSV", async () => {
    const semAulas = { matriculaId: 3, pessoaId: 12, nomeAluno: "Carla", matriculaAtiva: true, dataSaida: null,
      totalAulas: 0, presentes: 0, ausentesMarcados: 0, naoRegistrado: 0, faltasTotais: 0, percentualPresenca: 0 };
    vi.mocked(obterFrequenciaTurma).mockResolvedValue({
      departamentoId: 7, nomeDepartamento: "Jovens", dataInicio: "", dataFim: "",
      totalAulas: 2, totalAlunos: 3, totalPresentes: 2, totalAusentesMarcados: 1,
      totalNaoRegistrado: 0, percentualPresencaGeral: 66.67, alunos: [...alunos, semAulas], aulas: [],
      aulasPendentes: [],
    } as any);

    const wrapper = await montar();

    const tracos = wrapper.findAll('[data-testid="frequencia-aluno-sem-aulas"]');
    expect(tracos).toHaveLength(1);
    expect(tracos[0]!.text()).toBe("—");
    const linhaCarla = tracos[0]!.element.closest("tr")!;
    expect(linhaCarla.textContent).toContain("Carla");
    expect(linhaCarla.textContent).not.toContain("0%");
    // Quem teve aula e não esteve presente continua com 0%.
    const linhaBruno = wrapper.findAll("tr").find((tr) => tr.text().includes("Bruno"))!;
    expect(linhaBruno.text()).toContain("0%");

    // CSV: uma coluna "% Presença", com o traço para quem não teve aula.
    const csv = csvDaTabela(wrapper, "frequencia-alunos");
    expect(csv.split("\n")[0]!.match(/"% Presença"/g)).toHaveLength(1);
    expect(csv).toContain('"Carla","","0","0","—"');
    expect(csv).toContain('"Bruno","Saiu em 09/09/2026","0","1","0"');
    expect(cabecalhosVisiveis(wrapper, "frequencia-alunos").filter((h) => h === "% Presença")).toHaveLength(1);

    // Quarto grupo: "Não registrado" saiu das duas tabelas e do CSV (valor sempre zero).
    expect(cabecalhosVisiveis(wrapper, "frequencia-alunos")).not.toContain("Não registrado");
    expect(cabecalhosVisiveis(wrapper, "frequencia-aulas")).not.toContain("Não registrado");
    expect(csv).not.toContain("Não registrado");
    wrapper.unmount();
  });
});

describe("PaginaRelatoriosEbd — estado na URL (quarto grupo)", () => {
  beforeAll(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false, media: query, onchange: null,
        addListener: vi.fn(), removeListener: vi.fn(),
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      })),
    });
    Object.defineProperty(window, "ResizeObserver", {
      writable: true,
      value: class { observe() {} unobserve() {} disconnect() {} },
    });
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });
  it("turma, período, aba e top vêm do endereço e o relatório abre com eles", async () => {
    vi.mocked(obterRankingFaltas).mockClear();
    const wrapper = await montar("Admin", "/relatorios/ebd?turma=7&aba=ranking&inicio=2026-11-01&fim=2026-11-30&top=5");

    expect(obterRankingFaltas).toHaveBeenCalledWith({
      departamentoId: 7, dataInicio: "2026-11-01", dataFim: "2026-11-30", top: 5,
    });
    expect(roteadorAtual.currentRoute.value.query).toEqual({
      turma: "7", aba: "ranking", inicio: "2026-11-01", fim: "2026-11-30", top: "5",
    });
    wrapper.unmount();
  });

  it("valores inválidos: turma que não está na lista, Resumo do dia para o Professor e período invertido valem o padrão", async () => {
    vi.mocked(obterFrequenciaTurma).mockClear();
    const wrapper = await montar("Professor", "/relatorios/ebd?turma=99&aba=resumo&inicio=2026-12-01&fim=2026-11-01");

    expect(obterFrequenciaTurma).toHaveBeenCalledTimes(1);
    expect(vi.mocked(obterFrequenciaTurma).mock.calls[0]![0].departamentoId).toBe(7);
    expect(roteadorAtual.currentRoute.value.query).toEqual({ turma: "7" });
    wrapper.unmount();
  });

  it("limiares do acompanhamento: o que é digitado vai para o endereço, com decimais", async () => {
    const wrapper = await montar("Admin", "/relatorios/ebd?turma=7&aba=acompanhamento&critico=60.5");
    expect(campoNumerico(wrapper, "relatorio-filtro-limiar-critico").props("modelValue")).toBe(60.5);

    await campoNumerico(wrapper, "relatorio-filtro-limiar-atencao").vm.$emit("update:modelValue", 80);
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.query).toEqual({
      turma: "7", aba: "acompanhamento", atencao: "80", critico: "60.5",
    });
    wrapper.unmount();
  });
});
