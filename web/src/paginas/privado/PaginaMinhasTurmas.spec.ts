import { flushPromises, mount } from "@vue/test-utils";
import SelectButton from "primevue/selectbutton";
import PrimeVue from "primevue/config";
import { ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaMinhasTurmas from "./PaginaMinhasTurmas.vue";
import { listarMinhasTurmas, type MinhaTurmaVM } from "../../aplicacao/servicos/meusDadosServico";

// Ajuste C3 (RF5 / CSU06): filtro de situação em Minhas Turmas, no padrão de Turmas EBD,
// começando em Ativas; filtro no cliente, para os cartões e para a tabela, com a mensagem
// de lista vazia de acordo com o filtro. Serviço da API simulado.
const compacta = ref(true);
vi.mock("../../aplicacao/composables/usarTelaCompacta", () => ({
  usarTelaCompacta: () => compacta,
}));

const sessao = vi.hoisted(() => ({ isAdministrativo: false }));
vi.mock("../../aplicacao/armazenamentos/autenticacaoStore", () => ({
  usarAutenticacaoStore: () => sessao,
}));

vi.mock("../../aplicacao/servicos/meusDadosServico", () => ({
  listarMinhasTurmas: vi.fn(),
}));

function turma(departamentoId: number, nome: string, ativo: boolean): MinhaTurmaVM {
  return { departamentoId, nome, tipo: "EBD", ativo, vinculo: "Aluno", matriculado: true, responsavel: null };
}

const ATIVA = turma(7, "Jovens", true);
const INATIVA = turma(9, "Turma antiga", false);

let roteadorAtual: ReturnType<typeof createRouter>;

async function montar(turmas: MinhaTurmaVM[], endereco = "/minhas-turmas") {
  vi.mocked(listarMinhasTurmas).mockResolvedValue(turmas);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:pathMatch(.*)*", component: { template: "<div />" } }],
  });
  await router.push(endereco);
  roteadorAtual = router;
  await router.isReady();

  const wrapper = mount(PaginaMinhasTurmas, { global: { plugins: [router, PrimeVue] } });
  await flushPromises();
  return wrapper;
}

async function filtrar(wrapper: Awaited<ReturnType<typeof montar>>, opcao: string) {
  const botao = wrapper
    .get('[data-testid="minhas-turmas-filtro-situacao"]')
    .findAll("button")
    .find((b) => b.text() === opcao);
  expect(botao, `opção ${opcao} do filtro`).toBeDefined();
  await botao!.trigger("click");
  await flushPromises();
}

function titulosDosCartoes(wrapper: Awaited<ReturnType<typeof montar>>) {
  return wrapper
    .findAll('[data-testid="minhas-turmas-cartao"]')
    .map((c) => c.find(".cartao-item-titulo").text());
}

describe("PaginaMinhasTurmas — filtro de situação (ajuste C3)", () => {
  beforeEach(() => {
    compacta.value = true;
  });

  it("começa em Ativas e esconde a turma inativa", async () => {
    const wrapper = await montar([INATIVA, ATIVA]);

    const ativas = wrapper
      .get('[data-testid="minhas-turmas-filtro-situacao"]')
      .findAll("button")
      .find((b) => b.text() === "Ativas")!;
    expect(ativas.attributes("aria-pressed")).toBe("true");
    expect(titulosDosCartoes(wrapper)).toEqual(["Jovens"]);

    // Clicar de novo na opção marcada não deixa o filtro vazio (allowEmpty = false).
    await filtrar(wrapper, "Ativas");
    expect(ativas.attributes("aria-pressed")).toBe("true");
    expect(titulosDosCartoes(wrapper)).toEqual(["Jovens"]);
    wrapper.unmount();
  });

  it("Inativas mostra só a turma inativa", async () => {
    const wrapper = await montar([INATIVA, ATIVA]);

    await filtrar(wrapper, "Inativas");

    expect(titulosDosCartoes(wrapper)).toEqual(["Turma antiga"]);
    expect(wrapper.get('[data-testid="minhas-turmas-cartao"]').text()).toContain("Inativa");
    wrapper.unmount();
  });

  it("Todas mostra as duas, também na tabela do desktop", async () => {
    compacta.value = false;
    const wrapper = await montar([INATIVA, ATIVA]);
    expect(wrapper.findAll("tbody tr")).toHaveLength(1);
    expect(wrapper.get("tbody").text()).toContain("Jovens");

    await filtrar(wrapper, "Todas");

    const linhas = wrapper.findAll("tbody tr");
    expect(linhas).toHaveLength(2);
    expect(wrapper.get("tbody").text()).toContain("Jovens");
    expect(wrapper.get("tbody").text()).toContain("Turma antiga");
    wrapper.unmount();
  });

  it("a lista vazia tem mensagem de acordo com o filtro escolhido", async () => {
    const soInativa = await montar([INATIVA]);
    expect(soInativa.text()).toContain("Nenhuma turma ativa.");
    soInativa.unmount();

    const soAtiva = await montar([ATIVA]);
    await filtrar(soAtiva, "Inativas");
    expect(soAtiva.text()).toContain("Nenhuma turma inativa.");
    soAtiva.unmount();

    // Na tabela do desktop, a mesma mensagem por filtro.
    compacta.value = false;
    const soInativaNaTabela = await montar([INATIVA]);
    expect(soInativaNaTabela.get("tbody").text()).toContain("Nenhuma turma ativa.");
    soInativaNaTabela.unmount();

    const soAtivaNaTabela = await montar([ATIVA]);
    await filtrar(soAtivaNaTabela, "Inativas");
    expect(soAtivaNaTabela.get("tbody").text()).toContain("Nenhuma turma inativa.");
    soAtivaNaTabela.unmount();

    const semVinculo = await montar([]);
    await filtrar(semVinculo, "Todas");
    expect(semVinculo.get("tbody").text()).toContain("Você ainda não participa de nenhuma turma.");
    semVinculo.unmount();
  });

  it("usa o cabeçalho padrão, com o Recarregar nas ações, e o rótulo do filtro sem estilo próprio (ajustes D2 e D5)", async () => {
    vi.mocked(listarMinhasTurmas).mockClear();
    const wrapper = await montar([ATIVA]);
    expect(listarMinhasTurmas).toHaveBeenCalledTimes(1);

    expect(wrapper.get("h2.page-header-titulo").text()).toBe("Minhas Turmas");
    expect(wrapper.get(".page-header-subtitulo").text()).toBe(
      "Turmas em que você estuda ou ensina",
    );
    const recarregar = wrapper.get('.page-header-acoes [data-testid="minhas-turmas-recarregar"]');
    expect(recarregar.text()).toContain("Recarregar");
    await recarregar.trigger("click");
    await flushPromises();
    expect(listarMinhasTurmas).toHaveBeenCalledTimes(2);

    // O "Mostrar:" herda o tamanho e a cor do texto, como os rótulos de filtro das outras telas.
    expect(wrapper.get("#minhas-turmas-filtro-rotulo").attributes("style")).toBeUndefined();
    wrapper.unmount();
  });
});

// RF5 / RF6: a pessoa que é aluno(a) e professor(a) da mesma turma vê as duas etiquetas e as
// duas ações (Abrir turma e Minha frequência), no celular e no desktop.
describe("PaginaMinhasTurmas — aluno e professor da mesma turma", () => {
  const PROFESSOR_E_ALUNO: MinhaTurmaVM = {
    departamentoId: 8, nome: "Adultos", tipo: "EBD", ativo: true,
    vinculo: "Professor", matriculado: true, responsavel: "Professor",
  };
  const SO_PROFESSOR: MinhaTurmaVM = { ...PROFESSOR_E_ALUNO, departamentoId: 10, nome: "Casais", matriculado: false };

  for (const tela of [true, false]) {
    it(`${tela ? "celular" : "desktop"}: duas etiquetas e as duas ações só para quem é também aluno(a)`, async () => {
      compacta.value = tela;
      const wrapper = await montar([PROFESSOR_E_ALUNO, SO_PROFESSOR]);
      const linhas = tela
        ? wrapper.findAll('[data-testid="minhas-turmas-cartao"]')
        : wrapper.findAll("tbody tr");
      const adultos = linhas.find((l) => l.text().includes("Adultos"))!;
      const casais = linhas.find((l) => l.text().includes("Casais"))!;

      expect(adultos.text()).toContain("Professor");
      expect(adultos.find('[data-testid="minhas-turmas-tambem-aluno"]').text()).toBe("Aluno");
      expect(adultos.find('[data-testid="minhas-turmas-abrir"]').exists()).toBe(true);
      expect(adultos.find('[data-testid="minhas-turmas-frequencia"]').exists()).toBe(true);

      expect(casais.find('[data-testid="minhas-turmas-tambem-aluno"]').exists()).toBe(false);
      expect(casais.find('[data-testid="minhas-turmas-frequencia"]').exists()).toBe(false);
      expect(casais.find('[data-testid="minhas-turmas-abrir"]').exists()).toBe(true);

      await adultos.get('[data-testid="minhas-turmas-frequencia"]').trigger("click");
      await flushPromises();
      expect(wrapper.vm.$router.currentRoute.value.path).toBe("/departamentos/8/minha-frequencia");
      wrapper.unmount();
    });
  }
});

describe("PaginaMinhasTurmas — situação na URL (quarto grupo)", () => {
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
  it("a situação vem do endereço e cada escolha volta para ele, sem o padrão", async () => {
    const wrapper = await montar([], "/minhas-turmas?situacao=inativas");
    const filtro = wrapper.findComponent(SelectButton);
    expect(filtro.props("modelValue")).toBe("inativas");

    await filtro.vm.$emit("update:modelValue", "todas");
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.query).toEqual({ situacao: "todas" });

    await filtro.vm.$emit("update:modelValue", "ativas");
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.query).toEqual({});
    wrapper.unmount();
  });

  it("valor inválido no endereço: abre com Ativas e o parâmetro sai", async () => {
    const wrapper = await montar([], "/minhas-turmas?situacao=arquivadas");
    expect(wrapper.findComponent(SelectButton).props("modelValue")).toBe("ativas");
    expect(roteadorAtual.currentRoute.value.query).toEqual({});
    wrapper.unmount();
  });
});

// Revisão de usabilidade (13/12/2026), MT1 e desenho 6.5: sem as colunas Tipo e Status,
// "Professor(a)" no lugar de "Responsável", "Minha frequência" e a dica de Turmas EBD para a
// gestão.
describe("PaginaMinhasTurmas — revisão de usabilidade", () => {
  afterEach(() => {
    compacta.value = true;
    sessao.isAdministrativo = false;
  });

  it("computador: colunas Turma, Professor(a) e Ações, sem Tipo nem Status", async () => {
    compacta.value = false;
    const aluno = await montar([{ ...ATIVA, responsavel: "Paula" }]);
    expect(aluno.findAll("thead th").map((th) => th.text().trim())).toEqual(["Turma", "Professor(a)", "Ações"]);
    expect(aluno.get("tbody").text()).toContain("Paula");
    expect(aluno.get('[data-testid="minhas-turmas-frequencia"]').text()).toContain("Minha frequência");
    aluno.unmount();
  });

  it("celular: o cartão diz Professor(a), sem o tipo", async () => {
    const wrapper = await montar([{ ...ATIVA, responsavel: "Paula" }]);
    const cartao = wrapper.get('[data-testid="minhas-turmas-cartao"]');
    expect(cartao.text()).toContain("Professor(a): Paula");
    expect(cartao.text()).not.toContain("EBD");
    expect(cartao.text()).not.toContain("Responsável");
    wrapper.unmount();
  });

  it("sem turma: a gestão é lembrada de Turmas EBD; o aluno, não", async () => {
    sessao.isAdministrativo = true;
    const gestao = await montar([]);
    expect(gestao.get('[data-testid="minhas-turmas-dica-gestao"]').text()).toBe("Para ver todas as turmas, use Turmas EBD.");
    gestao.unmount();

    sessao.isAdministrativo = false;
    const aluno = await montar([]);
    expect(aluno.find('[data-testid="minhas-turmas-dica-gestao"]').exists()).toBe(false);
    aluno.unmount();
  });
});

