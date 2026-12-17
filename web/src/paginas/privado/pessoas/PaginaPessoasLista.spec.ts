import { flushPromises, mount } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import Dropdown from "primevue/dropdown";
import Tooltip from "primevue/tooltip";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaPessoasLista from "./PaginaPessoasLista.vue";
import {
  atualizarPessoa,
  criarPessoa,
  listarPessoas,
  obterPessoa,
} from "../../../aplicacao/servicos/pessoasServico";
import { criarParentesco } from "../../../aplicacao/servicos/parentescosServico";

// Corretiva G3: o erro da API ao salvar Nova/Editar pessoa aparece dentro do diálogo —
// no topo quando a API devolve só a mensagem (400 `{ mensagem }`), junto ao campo quando
// devolve o campo (`errors` do ValidationProblemDetails) — nunca no topo da página, e
// some ao alterar um campo ou ao fechar o diálogo.
const { requererConfirmacao } = vi.hoisted(() => ({ requererConfirmacao: vi.fn() }));
vi.mock("primevue/useconfirm", () => ({
  useConfirm: () => ({ require: requererConfirmacao, close: vi.fn() }),
}));

function pessoa() {
  return {
    id: 1,
    nome: "Ana Lima",
    situacao: "Ativo",
    email: "ana@teste.com",
    celular: "",
    dataNascimento: null,
    sexo: null,
    estadoCivil: null,
    endereco: "",
    bairro: "",
    cidade: "",
    estado: "",
    cep: "",
    criadoEm: "2026-01-01T00:00:00Z",
    atualizadoEm: null,
    dataInativacao: null,
    possuiConta: false,
  };
}

vi.mock("../../../aplicacao/servicos/pessoasServico", () => ({
  listarPessoas: vi.fn(async () => [pessoa()]),
  obterPessoa: vi.fn(async () => pessoa()),
  criarPessoa: vi.fn(),
  atualizarPessoa: vi.fn(),
  importarPessoas: vi.fn(),
}));

vi.mock("../../../aplicacao/servicos/parentescosServico", () => ({
  listarParentescosDaPessoa: vi.fn(async () => []),
  criarParentesco: vi.fn(),
  removerParentesco: vi.fn(),
}));

vi.mock("../../../aplicacao/servicos/presencasPessoaServico", () => ({
  listarHistoricoPresencasDaPessoa: vi.fn(async () => []),
}));

const EM_USO = "Este e-mail já está em uso por outra pessoa.";
const rejeicao = (data: unknown) => ({ response: { status: 400, data } });

// O PageHeader lê a rota; a página é montada dentro de um RouterView.
let roteadorAtual: ReturnType<typeof createRouter>;

async function montar(endereco = "/pessoas") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/pessoas", component: PaginaPessoasLista }],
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

function erroDoDialogo() {
  return document.querySelector('[data-testid="pessoa-dialogo-erro"]');
}

function clicar(testid: string) {
  document.querySelector<HTMLButtonElement>(`[data-testid="${testid}"]`)!.click();
}

// Abre o ⋮ da primeira linha (ou cartão) e aciona o item pelo rótulo.
async function acionarNoMenu(wrapper: ReturnType<typeof mount>, rotulo: string) {
  await wrapper.get('[data-testid="menu-acoes"]').trigger("click");
  await flushPromises();
  const item = Array.from(document.querySelectorAll<HTMLElement>(".p-menu-item")).find((el) =>
    el.textContent?.includes(rotulo),
  );
  expect(item, `item "${rotulo}" no ⋮`).toBeDefined();
  item!.querySelector<HTMLElement>(".p-menu-item-link")!.click();
  await flushPromises();
}

function digitar(seletor: string, valor: string) {
  const campo = document.querySelector<HTMLInputElement>(seletor)!;
  campo.value = valor;
  campo.dispatchEvent(new Event("input"));
}

describe("PaginaPessoasLista — erro da API dentro do diálogo (Corretiva G3)", () => {
  // O Dropdown (Select) do PrimeVue consulta matchMedia; o jsdom não o implementa.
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
    vi.mocked(criarPessoa).mockReset();
    vi.mocked(atualizarPessoa).mockReset();
  });

  it("Nova pessoa: 400 com mensagem fica no topo do diálogo, some ao digitar e ao fechar", async () => {
    vi.mocked(criarPessoa).mockRejectedValue(rejeicao({ mensagem: EM_USO }));
    const wrapper = await montar();

    await wrapper.find('button[aria-label="Nova pessoa"]').trigger("click");
    await flushPromises();
    digitar("#pessoa-formulario-nome", "Bia Souza");
    await flushPromises();

    clicar("pessoa-dialogo-salvar");
    await flushPromises();
    expect(criarPessoa).toHaveBeenCalledTimes(1);
    expect(erroDoDialogo()!.textContent).toContain(EM_USO);
    // Nada no topo da página (o diálogo é teleportado para o body, fora do wrapper).
    expect(wrapper.text()).not.toContain(EM_USO);

    digitar("#pessoa-formulario-email", "outro@teste.com");
    await flushPromises();
    expect(erroDoDialogo()).toBeNull();

    clicar("pessoa-dialogo-salvar");
    await flushPromises();
    expect(erroDoDialogo()).not.toBeNull();

    clicar("pessoa-dialogo-cancelar");
    await flushPromises();
    await wrapper.find('button[aria-label="Nova pessoa"]').trigger("click");
    await flushPromises();
    expect(erroDoDialogo()).toBeNull();

    wrapper.unmount();
  });

  it("Editar pessoa: 400 por campo aparece junto ao campo, sem aviso no topo do diálogo", async () => {
    vi.mocked(atualizarPessoa).mockRejectedValue(
      rejeicao({ errors: { Celular: ["Celular inválido. Informe DDD + número."] } }),
    );
    const wrapper = await montar();

    const editar = wrapper.find("tbody .pi-pencil").element.closest("button")!;
    editar.click();
    await flushPromises();
    expect(document.querySelector<HTMLInputElement>("#pessoa-formulario-nome")!.value).toBe("Ana Lima");

    clicar("pessoa-dialogo-salvar");
    await flushPromises();
    expect(atualizarPessoa).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-testid="pessoa-celular-erro"]')!.textContent).toContain(
      "Celular inválido",
    );
    expect(erroDoDialogo()).toBeNull();
    expect(wrapper.text()).not.toContain("Alguns campos enviados são inválidos");

    wrapper.unmount();
  });

  // Corretiva G4: a validação local fica junto ao campo, sem toast.
  it("Nova pessoa sem nome: erro junto ao campo e a API não é chamada", async () => {
    const wrapper = await montar();

    await wrapper.find('button[aria-label="Nova pessoa"]').trigger("click");
    await flushPromises();
    clicar("pessoa-dialogo-salvar");
    await flushPromises();

    expect(document.querySelector('[data-testid="pessoa-nome-erro"]')!.textContent).toContain("Informe o nome da pessoa.");
    expect(criarPessoa).not.toHaveBeenCalled();

    wrapper.unmount();
  });

  // Corretiva G4: o diálogo de Parentescos tem a própria instância para o Adicionar: o
  // erro de regra aparece dentro dele, nunca no topo da página, e some ao trocar o campo.
  it("Parentescos: parente obrigatório junto ao campo; 400 da API no topo do diálogo, nada na página", async () => {
    const JA_REGISTRADO = "Este vínculo já está registrado.";
    vi.mocked(listarPessoas).mockResolvedValueOnce([
      pessoa(),
      { ...pessoa(), id: 2, nome: "Beto Lima", email: null },
    ]);
    vi.mocked(criarParentesco).mockRejectedValue(rejeicao({ mensagem: JA_REGISTRADO }));
    const wrapper = await montar();

    // Revisão de usabilidade (13/12/2026): Parentescos fica no ⋮ da linha.
    await acionarNoMenu(wrapper, "Parentescos");

    clicar("parentesco-dialogo-salvar");
    await flushPromises();
    expect(criarParentesco).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="parentesco-parente-erro"]')!.textContent).toContain("Selecione o parente.");

    const parente = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "pessoa-parentesco-parente");
    parente!.vm.$emit("update:modelValue", 2);
    const relacionamento = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "pessoa-parentesco-relacionamento");
    relacionamento!.vm.$emit("update:modelValue", "Pai");
    await flushPromises();
    expect(document.querySelector('[data-testid="parentesco-parente-erro"]')).toBeNull();

    clicar("parentesco-dialogo-salvar");
    await flushPromises();
    expect(criarParentesco).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-testid="parentesco-dialogo-erro"]')!.textContent).toContain(JA_REGISTRADO);
    expect(wrapper.text()).not.toContain(JA_REGISTRADO);

    relacionamento!.vm.$emit("update:modelValue", "Mãe");
    await flushPromises();
    expect(document.querySelector('[data-testid="parentesco-dialogo-erro"]')).toBeNull();

    wrapper.unmount();
  });
  // Corretiva G5: CEP gravado antes da máscara (10 dígitos). O InputMask mostra
  // "77777-777"; o formulário passa a guardar o mesmo valor, então a validação local não
  // barra o envio e a guarda da API (pessoa do único Admin) aparece no topo do diálogo.
  it("Editar pessoa com CEP antigo: envia o CEP mostrado e exibe a guarda do único Admin no topo", async () => {
    const UNICO_ADMIN = "Não é possível inativar a pessoa do único administrador ativo da igreja.";
    vi.mocked(obterPessoa).mockResolvedValueOnce({
      ...pessoa(),
      nome: "Daniel ADMIN",
      cep: "7777777777",
      possuiConta: true,
    });
    vi.mocked(atualizarPessoa).mockRejectedValue(rejeicao({ mensagem: UNICO_ADMIN }));
    const wrapper = await montar();

    clicar("pessoa-editar");
    await flushPromises();
    expect(document.querySelector<HTMLInputElement>("#pessoa-formulario-cep")!.value).toBe("77777-777");

    const situacao = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "pessoa-formulario-situacao");
    situacao!.vm.$emit("update:modelValue", "Inativo");
    await flushPromises();

    clicar("pessoa-dialogo-salvar");
    await flushPromises();
    // Inativar pelo Editar pede confirmação antes (decisão do autor de 15/12/2026).
    requererConfirmacao.mock.calls[requererConfirmacao.mock.calls.length - 1]![0].accept!();
    await flushPromises();
    expect(atualizarPessoa).toHaveBeenCalledTimes(1);
    expect(vi.mocked(atualizarPessoa).mock.calls[0]?.[1]).toMatchObject({ CEP: "77777-777", Situacao: "Inativo" });
    expect(document.querySelector('[data-testid="pessoa-cep-erro"]')).toBeNull();
    expect(erroDoDialogo()!.textContent).toContain(UNICO_ADMIN);
    expect(wrapper.text()).not.toContain(UNICO_ADMIN);

    wrapper.unmount();
  });
});

// Decisão do autor de 15/12/2026, regra dos diálogos de Editar: Situação Inativa pede
// confirmação com a consequência que a API aplica (PessoaServico.AtualizarAsync).
describe("PaginaPessoasLista — Editar com Situação Inativa", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    requererConfirmacao.mockReset();
    vi.mocked(atualizarPessoa).mockReset();
    vi.mocked(atualizarPessoa).mockResolvedValue(undefined as never);
  });

  async function escolherInativaESalvar(possuiConta = false) {
    vi.mocked(obterPessoa).mockResolvedValueOnce({ ...pessoa(), possuiConta });
    const wrapper = await montar();
    clicar("pessoa-editar");
    await flushPromises();
    const situacao = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "pessoa-formulario-situacao");
    situacao!.vm.$emit("update:modelValue", "Inativo");
    await flushPromises();
    clicar("pessoa-dialogo-salvar");
    await flushPromises();
    return wrapper;
  }

  it("sem conta: pergunta com as matrículas e atribuições encerradas e grava ao aceitar", async () => {
    const wrapper = await escolherInativaESalvar();

    expect(requererConfirmacao).toHaveBeenCalledTimes(1);
    const opcoes = requererConfirmacao.mock.calls[0]![0];
    expect(opcoes.header).toBe("Inativar pessoa");
    expect(opcoes.message).toBe(
      "Deseja inativar Ana Lima? As matrículas e as atribuições ativas desta pessoa serão encerradas com a data de hoje. Reativar a pessoa depois não desfaz isso.",
    );
    expect(opcoes.acceptLabel).toBe("Inativar");
    expect(atualizarPessoa).not.toHaveBeenCalled();

    opcoes.accept!();
    await flushPromises();
    expect(atualizarPessoa).toHaveBeenCalledWith(1, expect.objectContaining({ Situacao: "Inativo" }));
    wrapper.unmount();
  });

  it("com conta: a mensagem avisa que a conta de acesso também é inativada", async () => {
    const wrapper = await escolherInativaESalvar(true);
    expect(requererConfirmacao.mock.calls[0]![0].message).toBe(
      "Deseja inativar Ana Lima? As matrículas e as atribuições ativas desta pessoa serão encerradas com a data de hoje. A conta de acesso dela também será inativada. Reativar a pessoa depois não desfaz isso.",
    );
    wrapper.unmount();
  });

  it("Cancelar na confirmação não grava e o diálogo continua aberto", async () => {
    const wrapper = await escolherInativaESalvar();
    requererConfirmacao.mock.calls[0]![0].reject!();
    await flushPromises();
    expect(atualizarPessoa).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="pessoa-dialogo-salvar"]')).not.toBeNull();
    wrapper.unmount();
  });

  it("Salvar sem mudar a Situação não pergunta", async () => {
    const wrapper = await montar();
    clicar("pessoa-editar");
    await flushPromises();
    clicar("pessoa-dialogo-salvar");
    await flushPromises();
    expect(requererConfirmacao).not.toHaveBeenCalled();
    expect(atualizarPessoa).toHaveBeenCalledWith(1, expect.objectContaining({ Situacao: "Ativo" }));
    wrapper.unmount();
  });
});

describe("PaginaPessoasLista — situação na URL (quarto grupo)", () => {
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
  it("a situação vem do endereço (todas = filtro limpo) e volta para ele; a busca não vai para o endereço", async () => {
    const wrapper = await montar("/pessoas?situacao=todas");
    const filtro = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "pessoas-filtro-situacao")!;
    expect(filtro.props("modelValue")).toBeNull();

    await wrapper.get("#pessoas-filtro-busca").setValue("Maria");
    await filtro.vm.$emit("update:modelValue", "Inativo");
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.query).toEqual({ situacao: "inativas" });

    await filtro.vm.$emit("update:modelValue", "Ativo");
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.query).toEqual({});
    wrapper.unmount();
  });
});

// Revisão de usabilidade (13/12/2026), PE1 a PE3, R2-PE1, R2-PA1, R2-DG1 a R2-DG3: cartões no
// celular, ações com rótulo e ⋮, campos na ordem de uso, legenda do obrigatório, vínculo
// com o sentido no rótulo e foco no campo com erro.
describe("PaginaPessoasLista — revisão de usabilidade", () => {
  function definirTela(compacta: boolean) {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => ({ matches: compacta, addEventListener: () => undefined, removeEventListener: () => undefined }),
    });
  }

  const INATIVA = { ...pessoa(), id: 3, nome: "Joaquim Pereira", situacao: "Inativo", email: null, celular: null };

  beforeEach(() => {
    document.body.innerHTML = "";
    definirTela(false);
  });
  afterEach(() => definirTela(false));

  it("computador: colunas sem Nascimento e Criado em, Inativada em só fora de Ativas, Editar e o ⋮", async () => {
    vi.mocked(listarPessoas).mockResolvedValueOnce([pessoa(), INATIVA] as never);
    const wrapper = await montar();

    expect(wrapper.text()).toContain("Cadastro das pessoas da igreja");
    expect(wrapper.findAll("thead th").map((th) => th.text().trim())).toEqual([
      "Nome", "Situação", "Celular", "E-mail", "Ações",
    ]);
    expect(wrapper.find("tbody").text()).toContain("Ativa");
    expect(wrapper.get('[data-testid="pessoa-editar"]').text()).toContain("Editar");

    await wrapper.get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    expect(Array.from(document.querySelectorAll(".p-menu-item")).map((el) => el.textContent?.trim())).toEqual([
      "Parentescos",
      "Histórico de presenças",
    ]);
    wrapper.unmount();

    vi.mocked(listarPessoas).mockResolvedValueOnce([pessoa(), INATIVA] as never);
    const todas = await montar("/pessoas?situacao=todas");
    expect(todas.findAll("thead th").map((th) => th.text().trim())).toContain("Inativada em");
    todas.unmount();
  });

  it("celular: cartões com contato, etiqueta só na inativa, Importar CSV como botão no cabeçalho", async () => {
    definirTela(true);
    vi.mocked(listarPessoas).mockResolvedValueOnce([pessoa(), INATIVA] as never);
    const wrapper = await montar("/pessoas?situacao=todas");

    expect(wrapper.find("table").exists()).toBe(false);
    const cartoes = wrapper.findAll('[data-testid="pessoa-cartao"]');
    expect(cartoes.map((c) => c.find(".cartao-item-titulo").text())).toEqual(["Ana Lima", "Joaquim Pereira"]);
    expect(cartoes[0]!.text()).toContain("ana@teste.com");
    expect(cartoes[0]!.find(".cartao-item-chips").exists()).toBe(false);
    expect(cartoes[1]!.text()).toContain("Inativa");
    expect(cartoes[1]!.text()).toContain("Sem contato cadastrado");
    expect(wrapper.find('button[aria-label="Recarregar"]').text()).toBe("");
    // Importar CSV é a única ação do cabeçalho: botão direto, sem ⋮ (ajuste de 14/12/2026).
    expect(wrapper.find('button[aria-label="Mais ações de Pessoas"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="pessoa-importar"]').text()).toContain("Importar CSV");
    wrapper.unmount();
  });

  it("Nova pessoa: legenda do obrigatório, sem Situação, contato antes do endereço; Editar tem Situação e Salvar", async () => {
    const wrapper = await montar();

    clicar("pessoa-nova");
    await flushPromises();
    const dialogo = document.querySelector(".p-dialog")!;
    expect(dialogo.querySelector('[data-testid="legenda-obrigatorio"]')!.textContent).toBe("Campos com * são obrigatórios.");
    expect(dialogo.querySelector("#pessoa-formulario-situacao")).toBeNull();
    const ids = Array.from(dialogo.querySelectorAll("input[id]")).map((el) => el.id);
    expect(ids.indexOf("pessoa-formulario-celular")).toBeLessThan(ids.indexOf("pessoa-formulario-cep"));
    expect(ids.indexOf("pessoa-formulario-cep")).toBe(ids.indexOf("pessoa-formulario-endereco") - 1);
    clicar("pessoa-dialogo-cancelar");
    await flushPromises();

    clicar("pessoa-editar");
    await flushPromises();
    expect(document.querySelector('[data-testid="pessoa-formulario-situacao"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="pessoa-dialogo-salvar"]')!.textContent).toContain("Salvar");
    wrapper.unmount();
  });

  it("CEP inválido: o foco vai para o campo CEP", async () => {
    const wrapper = await montar();

    clicar("pessoa-nova");
    await flushPromises();
    digitar("#pessoa-formulario-nome", "Carla");
    digitar("#pessoa-formulario-cep", "123");
    await flushPromises();
    clicar("pessoa-dialogo-salvar");
    await flushPromises();

    expect(document.querySelector('[data-testid="pessoa-cep-erro"]')).not.toBeNull();
    expect(document.activeElement?.id).toBe("pessoa-formulario-cep");
    wrapper.unmount();
  });

  it("Parentescos: título com o nome e o rótulo diz o sentido do vínculo", async () => {
    const wrapper = await montar();

    await acionarNoMenu(wrapper, "Parentescos");
    expect(document.querySelector(".p-dialog-title")!.textContent).toBe("Parentescos de Ana Lima");
    expect(document.querySelector('label[for="pessoa-parentesco-relacionamento"]')!.textContent).toContain(
      "O que essa pessoa é de Ana Lima *",
    );
    expect(document.querySelector('[data-testid="parentesco-dica"]')!.textContent!.replace(/\s+/g, " ")).toContain(
      "Exemplo: escolha Mãe se o parente é a mãe de Ana Lima.",
    );
    wrapper.unmount();
  });
});
