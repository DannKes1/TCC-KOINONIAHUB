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
  obterResumoDia,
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
    expect(wrapper.get('[data-testid="relatorio-limiar-atencao-rotulo"]').text()).toBe("Atenção: frequência até");
    expect(wrapper.get('[data-testid="relatorio-limiar-critico-rotulo"]').text()).toBe("Crítico: frequência até");
    // Ajuste visual de 14/12/2026: o "a partir de" foi para o próprio campo ("3 ou mais").
    expect(wrapper.get('[data-testid="relatorio-faltas-seguidas-rotulo"]').text()).toBe("Crítico: faltas seguidas");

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
      "Mostra os alunos em Atenção ou Crítico no período. Só contam as aulas Consolidadas.",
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
      "Atenção: frequência até 75% ou 2 faltas seguidas. " +
        "Crítico: frequência até 50% ou 3 faltas seguidas. As 2 faltas da Atenção não mudam.",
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
      "Atenção: frequência até 80% ou 2 faltas seguidas. " +
        "Crítico: frequência até 60,5% ou 4 faltas seguidas. As 2 faltas da Atenção não mudam.",
    );

    campoNumerico(wrapper, "relatorio-filtro-limiar-critico").vm.$emit("update:modelValue", 90);
    campoNumerico(wrapper, "relatorio-filtro-faltas-seguidas").vm.$emit("update:modelValue", 2);
    await flushPromises();
    expect(wrapper.get('[data-testid="relatorio-acompanhamento-regra"]').text()).toBe(
      "Atenção: frequência até 80%. " +
        "Crítico: frequência até 80% ou 2 faltas seguidas.",
    );
  });

  // Revisão de usabilidade (13/12/2026): sem o subtítulo que repetia os nomes das abas, e
  // Imprimir no fim do resultado, só para a gestão (RNFs 35.4 a 38.5).
  it("sem subtítulo, Buscar nos filtros e Imprimir no fim do resultado só para a gestão", async () => {
    // Ajuste de 14/12/2026: sem aula Consolidada no período (o mock padrão), não há Imprimir.
    const semAulas = await montar("Admin");
    expect(semAulas.find(".page-header-subtitulo").exists()).toBe(false);
    const filtros = semAulas.get(".filtros-relatorios");
    expect(filtros.find('[data-testid="relatorio-buscar"]').exists()).toBe(true);
    expect(semAulas.find('[data-testid="botao-imprimir"]').exists()).toBe(false);
    semAulas.unmount();

    vi.mocked(obterFrequenciaTurma).mockResolvedValueOnce({
      departamentoId: 7, nomeDepartamento: "Jovens", dataInicio: "", dataFim: "",
      totalAulas: 2, totalAlunos: 0, totalPresentes: 0, totalAusentesMarcados: 0,
      totalNaoRegistrado: 0, percentualPresencaGeral: 0, alunos: [], aulas: [], aulasPendentes: [],
    } as any);
    const gestao = await montar("Admin");
    expect(gestao.get(".barra-resultado").find('[data-testid="botao-imprimir"]').exists()).toBe(true);
    gestao.unmount();

    const professor = await montar("Professor");
    expect(professor.find(".page-header-subtitulo").exists()).toBe(false);
    expect(professor.find('[data-testid="botao-imprimir"]').exists()).toBe(false);
    professor.unmount();
  });

  // Ajuste de 14/12/2026: os três critérios ficam sempre à vista, numa linha própria abaixo
  // dos filtros (sem "Alterar"), com a regra em uso embaixo.
  it("critérios sempre visíveis, fora da linha dos filtros, com a regra embaixo", async () => {
    const wrapper = await montar();
    wrapperAtual = wrapper;
    await wrapper.get('[role="tab"][aria-label="Acompanhamento"], [role="tab"]:nth-of-type(2)').trigger("click");
    await flushPromises();

    const linha = wrapper.get('[data-testid="relatorio-criterios"]');
    expect(wrapper.get(".filtros-relatorios").find("#relatorio-filtro-limiar-atencao").exists()).toBe(false);
    for (const id of ["relatorio-filtro-limiar-atencao", "relatorio-filtro-limiar-critico", "relatorio-filtro-faltas-seguidas"]) {
      const campo = linha.find(`#${id}`);
      expect(campo.exists(), id).toBe(true);
      expect((campo.element as HTMLElement).closest("[style*='display: none']")).toBeNull();
    }
    expect(linha.text()).not.toContain("Alterar");
    expect(linha.get('[data-testid="relatorio-acompanhamento-regra"]').text()).toContain("Atenção: frequência até 75%");
    // Ajuste fino de 14/12/2026: no computador, o Buscar fica no fim da linha dos critérios,
    // depois de "Crítico: faltas seguidas"; nas outras abas, na linha de Turma. A linha tem o
    // título "Critérios de alerta" e as mesmas colunas de Turma, De e Até.
    const campos = linha.get(".criterios-campos");
    const filhos = campos.findAll(":scope > *");
    expect(filhos[filhos.length - 1]!.find('[data-testid="relatorio-buscar"]').exists()).toBe(true);
    expect(filhos[filhos.length - 2]!.find("#relatorio-filtro-faltas-seguidas").exists()).toBe(true);
    expect(wrapper.get(".filtros-relatorios").find('[data-testid="relatorio-buscar"]').exists()).toBe(false);
    expect(wrapper.findAll('[data-testid="relatorio-buscar"]')).toHaveLength(1);
    expect(linha.get("#relatorio-criterios-titulo").text()).toBe("Critérios de alerta");
    expect(wrapper.get(".filtros-relatorios").classes()).toContain("filtros-em-grade");
    expect(campos.classes()).toContain("filtros-em-grade");

    await wrapper.get('[role="tab"]:nth-of-type(1)').trigger("click");
    await flushPromises();
    expect(wrapper.get(".filtros-relatorios").find('[data-testid="relatorio-buscar"]').exists()).toBe(true);
  });

  it("'Como é calculado' abre no lugar, com o cálculo da frequência e das faltas seguidas", async () => {
    const wrapper = await montar();
    wrapperAtual = wrapper;
    await wrapper.get('[role="tab"][aria-label="Acompanhamento"], [role="tab"]:nth-of-type(2)').trigger("click");
    await flushPromises();

    const detalhe = wrapper.get('[data-testid="relatorio-como-calculado"]');
    expect((detalhe.element as HTMLElement).style.display).toBe("none");
    await wrapper.get('[data-testid="relatorio-como-calculado-botao"]').trigger("click");
    expect((detalhe.element as HTMLElement).style.display).toBe("");
    expect(detalhe.text()).toContain("Frequência: presenças divididas pelas aulas Consolidadas em que o aluno tem chamada.");
  });

  it("sem aula Consolidada no período: mensagem neutra, traço na frequência geral e nada de gráfico ou 'tudo certo'", async () => {
    const wrapper = await montar();
    wrapperAtual = wrapper;

    // Frequência (o mock padrão tem zero aulas): cartões com traço e a mensagem neutra.
    expect(wrapper.get('[data-testid="relatorio-frequencia-geral"]').text()).toContain("—");
    expect(wrapper.get('[data-testid="relatorio-sem-aulas"]').text()).toContain("Ainda não há aulas Consolidadas neste período.");
    expect(wrapper.findAllComponents(DataTable)).toHaveLength(0);

    await wrapper.get('[role="tab"][aria-label="Acompanhamento"], [role="tab"]:nth-of-type(2)').trigger("click");
    await flushPromises();
    expect(wrapper.get('[data-testid="relatorio-sem-aulas"]').text()).toContain("Ainda não há aulas Consolidadas neste período.");
    expect(wrapper.text()).not.toContain("Nenhum aluno em Atenção ou Crítico");
    expect(wrapper.text()).not.toContain("Distribuição da turma");
  });

  it("período padrão: os últimos 90 dias, como o Painel", async () => {
    const wrapper = await montar();
    wrapperAtual = wrapper;
    const hoje = new Date();
    const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 90);
    const ymd = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    expect(obterFrequenciaTurma).toHaveBeenLastCalledWith(
      expect.objectContaining({ dataInicio: ymd(inicio), dataFim: ymd(hoje) }),
    );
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

    // CSV: uma coluna "Frequência", com o traço para quem não teve aula.
    const csv = csvDaTabela(wrapper, "frequencia-alunos");
    expect(csv.split("\n")[0]!.match(/"Frequência"/g)).toHaveLength(1);
    expect(csv).toContain('"Carla","","0","0","—"');
    expect(csv).toContain('"Bruno","Saiu em 09/09/2026","0","1","0"');
    expect(cabecalhosVisiveis(wrapper, "frequencia-alunos").filter((h) => h === "Frequência")).toHaveLength(1);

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

// Revisão de usabilidade (13/12/2026): Resumo do dia com as contagens de aula numa linha,
// traço nos números das turmas sem aula Consolidada e as contagens só no CSV; no celular,
// cartões no lugar das tabelas (a tabela continua montada para o CSV).
describe("PaginaRelatoriosEbd — Resumo do dia e celular", () => {
  function matchMedia(compacta: boolean) {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: compacta && query.includes("max-width"), media: query, onchange: null,
        addListener: vi.fn(), removeListener: vi.fn(),
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      })),
    });
  }

  beforeAll(() => {
    Object.defineProperty(window, "ResizeObserver", {
      writable: true,
      value: class { observe() {} unobserve() {} disconnect() {} },
    });
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  const resumo = {
    data: "2026-12-06", totalPresentes: 15, totalAusentes: 4, totalVisitantes: 1,
    totalAulasConsolidadas: 1, totalAulasNaoRealizadas: 0, totalAulasPendentes: 1,
    aulasPendentes: [], aulasNaoRealizadas: [],
    turmas: [
      { departamentoId: 7, nome: "Adolescentes", temChamada: true, presentes: 15, ausentes: 4, visitantes: 1,
        aulasConsolidadas: 1, aulasNaoRealizadas: 0, aulasEmAberto: 0, pendenteFechamento: false },
      { departamentoId: 8, nome: "Jovem", temChamada: false, presentes: 0, ausentes: 0, visitantes: 0,
        aulasConsolidadas: 0, aulasNaoRealizadas: 0, aulasEmAberto: 1, pendenteFechamento: true },
    ],
  };

  it("Resumo do dia: linha das aulas, traço sem aula Consolidada, total geral e contagens no CSV", async () => {
    matchMedia(false);
    vi.mocked(obterResumoDia).mockResolvedValue(resumo as any);
    const wrapper = await montar("Admin", "/relatorios/ebd?aba=resumo&data=2026-12-06");

    expect(wrapper.get('[data-testid="resumo-aulas-do-dia"]').text()).toBe(
      "Aulas do dia: 1 Consolidada · 0 Não realizadas · 1 pendente de fechamento. Só aulas Consolidadas entram nos totais.",
    );
    const linhas = tabelaExportada(wrapper, "resumo-do-dia").findAll("tbody tr");
    expect(linhas[0]!.text()).toContain("15");
    expect(linhas[1]!.text()).toContain("1 pendente de fechamento");
    expect(linhas[1]!.findAll("td").slice(-3).map((td) => td.text())).toEqual(["—", "—", "—"]);
    expect(tabelaExportada(wrapper, "resumo-do-dia").find("tfoot").text()).toContain("Total geral");
    expect(cabecalhosVisiveis(wrapper, "resumo-do-dia")).not.toContain("Consolidadas");
    const csv = csvDaTabela(wrapper, "resumo-do-dia");
    expect(csv.split("\n")[0]).toContain('"Consolidadas","Não realizadas","Em aberto"');
    wrapper.unmount();
  });

  it("celular: alunos da frequência em cartões, com o percentual e as presenças; a tabela fica escondida", async () => {
    matchMedia(true);
    vi.mocked(obterFrequenciaTurma).mockResolvedValue({
      departamentoId: 7, nomeDepartamento: "Jovens", dataInicio: "", dataFim: "",
      totalAulas: 3, totalAlunos: 1, totalPresentes: 2, totalAusentesMarcados: 1,
      totalNaoRegistrado: 0, percentualPresencaGeral: 66.67, aulasPendentes: [], aulas: [],
      alunos: [{ matriculaId: 1, pessoaId: 10, nomeAluno: "Ana", matriculaAtiva: true, dataSaida: null,
        totalAulas: 3, presentes: 2, ausentesMarcados: 1, naoRegistrado: 0, faltasTotais: 1, percentualPresenca: 66.67 }],
    } as any);
    const wrapper = await montar();

    const cartao = wrapper.get('[data-testid="frequencia-alunos-cartoes"]');
    expect(cartao.text()).toContain("Ana");
    expect(cartao.text()).toContain("66,7%");
    expect(cartao.text()).toContain("2 presenças · 1 falta");
    expect((tabelaExportada(wrapper, "frequencia-alunos").element as HTMLElement).style.display).toBe("none");
    wrapper.unmount();
    matchMedia(false);
  });

  // Ajuste de 14/12/2026: no cartão do celular, "Saiu em" fica na linha de baixo do nome
  // (ao lado, o nome ficava com uma palavra por linha).
  it("celular: a etiqueta Saiu em fica abaixo do nome, não ao lado", async () => {
    matchMedia(true);
    vi.mocked(obterFrequenciaTurma).mockResolvedValueOnce({
      departamentoId: 7, nomeDepartamento: "Jovens", dataInicio: "", dataFim: "",
      totalAulas: 1, totalAlunos: 1, totalPresentes: 0, totalAusentesMarcados: 1,
      totalNaoRegistrado: 0, percentualPresencaGeral: 0, aulasPendentes: [], aulas: [],
      alunos: [{ matriculaId: 2, pessoaId: 11, nomeAluno: "Bruno de Oliveira Santos", matriculaAtiva: false,
        dataSaida: new Date(2026, 8, 9, 15, 0).toISOString(),
        totalAulas: 1, presentes: 0, ausentesMarcados: 1, naoRegistrado: 0, faltasTotais: 1, percentualPresenca: 0 }],
    } as any);
    const wrapper = await montar();

    const cartao = wrapper.get('[data-testid="frequencia-alunos-cartoes"] [data-testid="cartao-item"]');
    expect(cartao.find(".cartao-item-chips").text()).not.toContain("Saiu");
    expect(cartao.get(".cartao-item-meta").find('[data-testid="frequencia-cartao-saida"]').text()).toContain("Saiu em");
    wrapper.unmount();
    matchMedia(false);
  });

  // Ajuste visual de 14/12/2026: no celular, no Acompanhamento, o Buscar vem por último, depois
  // da frase da regra (antes ficava entre as datas e os critérios).
  it("celular: no Acompanhamento, o Buscar vem depois da frase da regra", async () => {
    matchMedia(true);
    const wrapper = await montar("Admin", "/relatorios/ebd?aba=acompanhamento");

    const linha = wrapper.get('[data-testid="relatorio-criterios"]');
    const filhos = linha.findAll(":scope > *");
    expect(filhos[filhos.length - 2]!.attributes("data-testid")).toBe("relatorio-acompanhamento-regra");
    expect(filhos[filhos.length - 1]!.find('[data-testid="relatorio-buscar"]').exists()).toBe(true);
    expect(wrapper.findAll('[data-testid="relatorio-buscar"]')).toHaveLength(1);
    wrapper.unmount();
    matchMedia(false);
  });
});

