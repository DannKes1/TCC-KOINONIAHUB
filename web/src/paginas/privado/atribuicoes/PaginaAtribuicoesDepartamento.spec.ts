import { flushPromises, mount } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import Dropdown from "primevue/dropdown";
import Tooltip from "primevue/tooltip";
import { createMemoryHistory, createRouter } from "vue-router";

import {
  atualizarAtribuicao,
  criarAtribuicao,
  encerrarAtribuicao,
  listarAtribuicoesPorDepartamento,
  obterAtribuicao,
} from "../../../aplicacao/servicos/atribuicoesServico";
import { listarPessoas } from "../../../aplicacao/servicos/pessoasServico";
import PaginaAtribuicoesDepartamento from "./PaginaAtribuicoesDepartamento.vue";

// Etapa 7.1 (RNF 21.5): na lista de atribuições da turma, a pessoa sem conta de
// acesso e a pessoa com conta de perfil Usuário recebem uma tag ao lado do nome;
// quem tem conta Professor ou administrativa não recebe nada.
const { requererConfirmacao } = vi.hoisted(() => ({ requererConfirmacao: vi.fn() }));

vi.mock("primevue/useconfirm", () => ({
  useConfirm: () => ({ require: requererConfirmacao, close: vi.fn() }),
}));

vi.mock("../../../aplicacao/armazenamentos/autenticacaoStore", () => ({
  usarAutenticacaoStore: () => ({ perfil: "Superintendente" }),
}));

vi.mock("../../../aplicacao/servicos/departamentosServico", () => ({
  obterDepartamento: vi.fn(async (id: number) => ({ id, nome: "Jovens", tipo: "EBD", ativo: true })),
}));

vi.mock("../../../aplicacao/servicos/pessoasServico", () => ({
  listarPessoas: vi.fn(async () => []),
}));

function atribuicao(id: number, pessoaNome: string, perfilConta: string | null) {
  return {
    id,
    pessoaId: id,
    pessoaNome,
    departamentoId: 7,
    departamentoNome: "Jovens",
    funcao: "Auxiliar",
    dataInicio: "2026-02-01T12:00:00Z",
    dataFim: null,
    ativo: true,
    perfilConta,
  };
}

vi.mock("../../../aplicacao/servicos/atribuicoesServico", () => ({
  listarAtribuicoesPorDepartamento: vi.fn(async () => [
    atribuicao(1, "Paula Lima", "Professor"),
    atribuicao(2, "Marcos Silva", "Usuario"),
    atribuicao(3, "Ana Souza", null),
  ]),
  obterAtribuicao: vi.fn(),
  criarAtribuicao: vi.fn(),
  atualizarAtribuicao: vi.fn(),
  encerrarAtribuicao: vi.fn(),
}));

let roteadorAtual: ReturnType<typeof createRouter>;

async function montar(endereco = "/departamentos/7/atribuicoes") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/departamentos/:departamentoId/atribuicoes", component: PaginaAtribuicoesDepartamento }],
  });
  await router.push(endereco);
  roteadorAtual = router;
  await router.isReady();

  const wrapper = mount({ template: "<RouterView />" }, {
    attachTo: document.body,
    global: { plugins: [router, PrimeVue], directives: { tooltip: Tooltip } },
  });
  await flushPromises();
  return wrapper;
}

describe("PaginaAtribuicoesDepartamento — aviso da conta (RNF 21.5)", () => {
  // O Dropdown (Select) do PrimeVue consulta matchMedia; o jsdom não o implementa
  // (mesma simulação de PaginaAulasTurma.spec).
  beforeAll(() => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => ({
        matches: false,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }),
    });
  });

  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("tag só para quem não acessa a turma: sem conta e conta de perfil Usuário", async () => {
    const wrapper = await montar();

    const linhas = wrapper.findAll("tbody tr");
    const porNome = Object.fromEntries(
      linhas.map((l) => [l.find(".atribuicao-pessoa span").text(), l]),
    );

    expect(porNome["Paula Lima"]!.find('[data-testid="atribuicao-aviso-conta"]').exists()).toBe(false);
    expect(porNome["Marcos Silva"]!.find('[data-testid="atribuicao-aviso-conta"]').text())
      .toBe("Conta com perfil Usuário: não acessa a turma");
    expect(porNome["Ana Souza"]!.find('[data-testid="atribuicao-aviso-conta"]').text()).toBe("Sem conta");
    expect(wrapper.findAll('[data-testid="atribuicao-aviso-conta"]')).toHaveLength(2);

    wrapper.unmount();
  });
});

// RF21: a função da atribuição é lista fechada (Professor ou Auxiliar). O campo não
// aceita digitação nem no diálogo "Nova atribuição" nem no de edição, e a tela não
// anuncia outras funções.
describe("PaginaAtribuicoesDepartamento — função em lista fechada (RF21)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  function conferirDropdownFechado(
    wrapper: Awaited<ReturnType<typeof montar>>,
    labelId: string,
    valorExibido: string,
  ) {
    const dropdowns = wrapper.findAllComponents(Dropdown).filter((d) => d.props("labelId") === labelId);
    expect(dropdowns, labelId).toHaveLength(1);

    const dropdown = dropdowns[0]!;
    expect(dropdown.props("editable")).toBe(false);
    expect((dropdown.props("options") as Array<{ label: string }>).map((o) => o.label)).toEqual([
      "Professor",
      "Auxiliar",
    ]);

    // Sem `editable`, a etiqueta é um span: não há campo de texto para digitar outra função.
    const etiqueta = document.getElementById(labelId);
    expect(etiqueta?.tagName).toBe("SPAN");
    expect(etiqueta?.textContent?.trim()).toBe(valorExibido);
  }

  it("Nova atribuição: Dropdown fechado só com Professor e Auxiliar; subtítulo sem líderes", async () => {
    const wrapper = await montar();

    expect(wrapper.text()).toContain("Gestão de professores e auxiliares da turma");
    expect(wrapper.text()).not.toContain("líderes");

    await wrapper.find("button[aria-label='Nova atribuição']").trigger("click");
    await flushPromises();

    conferirDropdownFechado(wrapper, "atribuicao-criacao-funcao", "Professor");

    wrapper.unmount();
  });

  it("Editar atribuição: Dropdown fechado só com Professor e Auxiliar", async () => {
    const wrapper = await montar();
    vi.mocked(obterAtribuicao).mockResolvedValueOnce(atribuicao(1, "Paula Lima", "Professor"));

    await wrapper.find("tbody tr .pi-pencil").trigger("click");
    await flushPromises();

    // A atribuição carregada é Auxiliar: o campo mostra o valor gravado.
    conferirDropdownFechado(wrapper, "atribuicao-edicao-funcao", "Auxiliar");

    wrapper.unmount();
  });
});

// Corretiva G4: o erro de regra da API aparece dentro do diálogo (criação e edição),
// nunca no topo da página, e some ao alterar um campo; a validação local fica junto ao
// campo, sem toast.
describe("PaginaAtribuicoesDepartamento — erro dentro do diálogo (Corretiva G4)", () => {
  const rejeicao = (mensagem: string) => ({ response: { status: 400, data: { mensagem } } });

  beforeEach(() => {
    document.body.innerHTML = "";
    vi.mocked(criarAtribuicao).mockReset();
    vi.mocked(atualizarAtribuicao).mockReset();
  });

  function clicar(testid: string) {
    document.querySelector<HTMLButtonElement>(`[data-testid="${testid}"]`)!.click();
  }

  it("Nova atribuição: 400 com mensagem no topo do diálogo, nada na página, some ao trocar a função", async () => {
    const JA_TEM = "Esta pessoa já tem uma atribuição ativa nesta turma.";
    vi.mocked(listarPessoas).mockResolvedValueOnce([
      { id: 10, nome: "Pessoa Dez", email: null, situacao: "Ativo", possuiConta: false } as any,
    ]);
    vi.mocked(criarAtribuicao).mockRejectedValue(rejeicao(JA_TEM));
    const wrapper = await montar();

    await wrapper.find("button[aria-label='Nova atribuição']").trigger("click");
    await flushPromises();

    // Sem pessoa: erro junto ao campo e a API não é chamada.
    clicar("atribuicao-criacao-salvar");
    await flushPromises();
    expect(document.querySelector('[data-testid="atribuicao-criacao-pessoa-erro"]')!.textContent)
      .toContain("Selecione a pessoa para a atribuição.");
    expect(criarAtribuicao).not.toHaveBeenCalled();

    const pessoa = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "atribuicao-criacao-pessoa");
    pessoa!.vm.$emit("update:modelValue", 10);
    await flushPromises();
    expect(document.querySelector('[data-testid="atribuicao-criacao-pessoa-erro"]')).toBeNull();

    clicar("atribuicao-criacao-salvar");
    await flushPromises();
    expect(criarAtribuicao).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-testid="atribuicao-criacao-erro"]')!.textContent).toContain(JA_TEM);
    expect(wrapper.text()).not.toContain(JA_TEM);

    const funcao = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "atribuicao-criacao-funcao");
    funcao!.vm.$emit("update:modelValue", "Auxiliar");
    await flushPromises();
    expect(document.querySelector('[data-testid="atribuicao-criacao-erro"]')).toBeNull();

    wrapper.unmount();
  });

  it("Editar atribuição: 400 com mensagem no topo do diálogo, nada na página", async () => {
    const RECUSA = "A atribuição não pode ser alterada.";
    vi.mocked(atualizarAtribuicao).mockRejectedValue(rejeicao(RECUSA));
    const wrapper = await montar();
    vi.mocked(obterAtribuicao).mockResolvedValueOnce(atribuicao(1, "Paula Lima", "Professor"));

    await wrapper.find("tbody tr .pi-pencil").trigger("click");
    await flushPromises();
    clicar("atribuicao-edicao-salvar");
    await flushPromises();

    expect(atualizarAtribuicao).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-testid="atribuicao-edicao-erro"]')!.textContent).toContain(RECUSA);
    expect(wrapper.text()).not.toContain(RECUSA);

    wrapper.unmount();
  });
});

// CSU18 FA1 (encerrar atribuição) pela tela: o botão pede confirmação, só depois chama o
// encerramento e recarrega a lista; a atribuição já encerrada não oferece o botão ativo.
// A data de fim gravada e o 403 do Professor estão no xUnit RF22_EncerrarAtribuicaoTests.
describe("PaginaAtribuicoesDepartamento — encerrar atribuição (CSU18 FA1)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    requererConfirmacao.mockReset();
    vi.mocked(encerrarAtribuicao).mockReset();
    vi.mocked(listarAtribuicoesPorDepartamento).mockClear();
  });

  it("Encerrar pede confirmação, chama o encerramento e recarrega; a encerrada fica sem a ação", async () => {
    vi.mocked(listarAtribuicoesPorDepartamento).mockResolvedValueOnce([
      atribuicao(1, "Paula Lima", "Professor"),
      { ...atribuicao(4, "Rui Costa", "Professor"), ativo: false, dataFim: "2026-06-01T12:00:00Z" },
    ]);
    vi.mocked(encerrarAtribuicao).mockResolvedValue(undefined);
    const wrapper = await montar();

    const linha = (nome: string) => wrapper.findAll("tbody tr").find((l) => l.text().includes(nome))!;
    // Revisão de usabilidade (13/12/2026): Encerrar fica no ⋮, em vermelho; a encerrada
    // não tem o ⋮.
    // Decisão do autor de 15/12/2026: ação de perigo fica no ⋮ mesmo sendo a única.
    expect(linha("Rui Costa").find('[data-testid="atribuicao-encerrar"]').exists()).toBe(false);
    expect(linha("Rui Costa").find('[data-testid="menu-acoes"]').exists()).toBe(false);

    expect(linha("Paula Lima").find('[data-testid="atribuicao-encerrar"]').exists()).toBe(false);
    await linha("Paula Lima").get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    const itens = Array.from(document.querySelectorAll<HTMLElement>(".p-menu-item"));
    expect(itens.map((el) => el.textContent?.trim())).toEqual(["Encerrar atribuição"]);
    expect(itens[0]!.classList).toContain("menu-item-perigo");
    itens[0]!.querySelector<HTMLElement>(".p-menu-item-link")!.click();
    await flushPromises();

    expect(requererConfirmacao).toHaveBeenCalledTimes(1);
    const opcoes = requererConfirmacao.mock.calls[0]![0];
    expect(opcoes.header).toBe("Encerrar atribuição");
    expect(opcoes.message).toBe('Deseja encerrar a atribuição "Auxiliar" de "Paula Lima"?');
    expect(opcoes.acceptLabel).toBe("Encerrar");
    expect(encerrarAtribuicao).not.toHaveBeenCalled();

    await opcoes.accept();
    await flushPromises();

    expect(encerrarAtribuicao).toHaveBeenCalledWith(1);
    expect(listarAtribuicoesPorDepartamento).toHaveBeenCalledTimes(2);

    wrapper.unmount();
  });
});

// Revisão de usabilidade (13/12/2026), AT1 e AT2: filtro na hora (sem Aplicar e Limpar),
// busca só pelo nome, "Situação" com Ativas e Inativas, e cartões no celular.
// Testes manuais da Tela 3 (15/12/2026), regra dos diálogos de Editar: Situação Inativa pelo
// Editar encerra a atribuição, então pede a mesma confirmação do "Encerrar atribuição" do ⋮.
describe("PaginaAtribuicoesDepartamento — Editar com Situação Inativa", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    requererConfirmacao.mockReset();
    vi.mocked(atualizarAtribuicao).mockReset();
    vi.mocked(atualizarAtribuicao).mockResolvedValue(undefined as never);
  });

  async function abrirEditar() {
    const wrapper = await montar();
    vi.mocked(obterAtribuicao).mockResolvedValueOnce(atribuicao(1, "Paula Lima", "Professor"));
    await wrapper.find("tbody tr .pi-pencil").trigger("click");
    await flushPromises();
    return wrapper;
  }

  async function escolherInativaESalvar(wrapper: ReturnType<typeof mount>) {
    const situacao = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "atribuicao-edicao-status");
    situacao!.vm.$emit("update:modelValue", false);
    await flushPromises();
    document.querySelector<HTMLButtonElement>('[data-testid="atribuicao-edicao-salvar"]')!.click();
    await flushPromises();
  }

  it("Salvar pede a confirmação do Encerrar atribuição e grava ao aceitar", async () => {
    const wrapper = await abrirEditar();
    await escolherInativaESalvar(wrapper);

    expect(requererConfirmacao).toHaveBeenCalledTimes(1);
    const opcoes = requererConfirmacao.mock.calls[0]![0];
    expect(opcoes.header).toBe("Encerrar atribuição");
    expect(opcoes.message).toBe('Deseja encerrar a atribuição "Auxiliar" de "Paula Lima"?');
    expect(opcoes.acceptLabel).toBe("Encerrar");
    expect(atualizarAtribuicao).not.toHaveBeenCalled();

    opcoes.accept();
    await flushPromises();
    expect(atualizarAtribuicao).toHaveBeenCalledWith(1, expect.objectContaining({ Ativo: false }));
    wrapper.unmount();
  });

  it("Cancelar na confirmação não grava e o diálogo continua aberto", async () => {
    const wrapper = await abrirEditar();
    await escolherInativaESalvar(wrapper);

    requererConfirmacao.mock.calls[0]![0].reject();
    await flushPromises();
    expect(atualizarAtribuicao).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="atribuicao-edicao-salvar"]')).not.toBeNull();
    wrapper.unmount();
  });

  it("Salvar sem mudar a Situação não pergunta", async () => {
    const wrapper = await abrirEditar();
    document.querySelector<HTMLButtonElement>('[data-testid="atribuicao-edicao-salvar"]')!.click();
    await flushPromises();

    expect(requererConfirmacao).not.toHaveBeenCalled();
    expect(atualizarAtribuicao).toHaveBeenCalledWith(1, expect.objectContaining({ Ativo: true }));
    wrapper.unmount();
  });
});

describe("PaginaAtribuicoesDepartamento — filtro imediato e cartões (AT1, AT2)", () => {
  function definirTela(compacta: boolean) {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => ({ matches: compacta, addEventListener: () => undefined, removeEventListener: () => undefined }),
    });
  }

  beforeEach(() => {
    document.body.innerHTML = "";
    vi.mocked(listarAtribuicoesPorDepartamento).mockClear();
  });
  afterEach(() => definirTela(false));

  it("trocar a função recarrega na hora; não há Aplicar filtros nem Limpar; a busca é só pelo nome", async () => {
    definirTela(false);
    const wrapper = await montar();
    expect(wrapper.find('[data-testid="atribuicoes-aplicar-filtros"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="atribuicoes-limpar-filtros"]').exists()).toBe(false);
    expect(wrapper.text()).toContain("Situação");
    expect(wrapper.text()).not.toContain("Status");

    const funcao = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "atribuicao-filtro-funcao")!;
    await funcao.vm.$emit("update:modelValue", "Professor");
    await flushPromises();
    expect(listarAtribuicoesPorDepartamento).toHaveBeenLastCalledWith(7, { funcao: "Professor", ativo: true });

    const situacao = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "atribuicao-filtro-status")!;
    expect((situacao.props("options") as Array<{ label: string }>).map((o) => o.label)).toEqual(["Ativas", "Inativas"]);

    await wrapper.get("#atribuicao-filtro-busca").setValue("auxiliar");
    await flushPromises();
    expect(wrapper.text()).toContain("Nenhuma atribuição encontrada");
    wrapper.unmount();
  });

  it("celular: um cartão por pessoa, com a função, desde quando, Editar e o ⋮", async () => {
    definirTela(true);
    vi.mocked(listarAtribuicoesPorDepartamento).mockResolvedValueOnce([
      atribuicao(1, "Paula Lima", "Professor"),
      { ...atribuicao(4, "Rui Costa", "Professor"), ativo: false, dataFim: "2026-06-01T12:00:00Z" },
      atribuicao(3, "Ana Souza", null),
    ]);
    const wrapper = await montar();

    expect(wrapper.find("table").exists()).toBe(false);
    const cartoes = wrapper.findAll('[data-testid="atribuicao-cartao"]');
    expect(cartoes.map((c) => c.find(".cartao-item-titulo").text())).toEqual(["Ana Souza", "Paula Lima", "Rui Costa"]);
    expect(cartoes[1]!.text()).toContain("Auxiliar");
    expect(cartoes[1]!.text()).toContain("Desde 01/02/2026");
    expect(cartoes[1]!.text()).not.toContain("Encerrada");
    expect(cartoes[2]!.text()).toContain("Encerrada");
    expect(cartoes[2]!.text()).toContain("até 01/06/2026");
    expect(cartoes[0]!.find('[data-testid="atribuicao-aviso-conta"]').text()).toBe("Sem conta");
    expect(cartoes[1]!.find('[data-testid="atribuicao-editar"]').text()).toContain("Editar");
    // Encerrar fica no ⋮ (decisão do autor de 15/12/2026); a encerrada não tem ⋮.
    expect(cartoes[1]!.find('[data-testid="menu-acoes"]').exists()).toBe(true);
    expect(cartoes[1]!.find('[data-testid="atribuicao-encerrar"]').exists()).toBe(false);
    expect(cartoes[2]!.find('[data-testid="menu-acoes"]').exists()).toBe(false);
    wrapper.unmount();
  });
});

describe("PaginaAtribuicoesDepartamento — função e situação na URL (quarto grupo)", () => {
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
  it("a lista abre com os filtros do endereço, e cada escolha volta para ele", async () => {
    vi.mocked(listarAtribuicoesPorDepartamento).mockClear();
    const wrapper = await montar("/departamentos/7/atribuicoes?funcao=auxiliar&situacao=inativas");

    expect(listarAtribuicoesPorDepartamento).toHaveBeenCalledWith(7, { funcao: "Auxiliar", ativo: false });

    const filtro = (id: string) => wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === id)!;
    await wrapper.get("#atribuicao-filtro-busca").setValue("Paula");
    await filtro("atribuicao-filtro-funcao").vm.$emit("update:modelValue", null);
    await filtro("atribuicao-filtro-status").vm.$emit("update:modelValue", "true");
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.query).toEqual({});
    wrapper.unmount();
  });
});
