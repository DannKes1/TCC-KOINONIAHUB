import { flushPromises, mount } from "@vue/test-utils";
import SelectButton from "primevue/selectbutton";
import PrimeVue from "primevue/config";
import Tooltip from "primevue/tooltip";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaDepartamentosLista from "./PaginaDepartamentosLista.vue";
import {
  atualizarDepartamento,
  criarDepartamento,
  listarDepartamentos,
} from "../../../aplicacao/servicos/departamentosServico";

// Corretiva G4: o erro da API ao salvar a turma aparece dentro do diálogo (no topo quando
// a API devolve só a mensagem), nunca no topo da página, e some ao alterar um campo; a
// validação local aparece junto ao campo, sem toast.
const { requererConfirmacao } = vi.hoisted(() => ({ requererConfirmacao: vi.fn() }));

vi.mock("primevue/useconfirm", () => ({
  useConfirm: () => ({ require: requererConfirmacao, close: vi.fn() }),
}));

const sessao = vi.hoisted(() => ({ perfil: "Admin", isAdministrativo: true }));
vi.mock("../../../aplicacao/armazenamentos/autenticacaoStore", () => ({
  usarAutenticacaoStore: () => sessao,
}));

vi.mock("../../../aplicacao/servicos/departamentosServico", () => ({
  listarDepartamentos: vi.fn(async () => [
    { id: 7, nome: "Jovens", tipo: "EBD", ativo: true, descricao: null, imagemUrl: null },
    { id: 8, nome: "Adultos", tipo: "EBD", ativo: false, descricao: null, imagemUrl: null },
  ]),
  criarDepartamento: vi.fn(),
  atualizarDepartamento: vi.fn(),
}));

const EM_USO = "Já existe uma turma com este nome.";
const rejeicao = (data: unknown) => ({ response: { status: 400, data } });

let roteadorAtual: ReturnType<typeof createRouter>;

async function montar(endereco = "/departamentos") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/departamentos", component: PaginaDepartamentosLista },
      { path: "/departamentos/:id/:aba?", component: { template: "<div />" } },
    ],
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
  return document.querySelector('[data-testid="turma-dialogo-erro"]');
}

function clicar(testid: string) {
  document.querySelector<HTMLButtonElement>(`[data-testid="${testid}"]`)!.click();
}

function itemDoMenu(rotulo: string) {
  return Array.from(document.querySelectorAll<HTMLElement>(".p-menu-item")).find((el) =>
    el.textContent?.includes(rotulo),
  );
}

// Abre o ⋮ da primeira linha (ou do elemento dado) e clica no item com o rótulo.
async function acionarNoMenu(dentro: { get: (s: string) => { trigger: (e: string) => Promise<unknown> } }, rotulo: string) {
  await dentro.get('[data-testid="menu-acoes"]').trigger("click");
  await flushPromises();
  itemDoMenu(rotulo)!.querySelector<HTMLElement>(".p-menu-item-link")!.click();
  await flushPromises();
}

function digitar(seletor: string, valor: string) {
  const campo = document.querySelector<HTMLInputElement>(seletor)!;
  campo.value = valor;
  campo.dispatchEvent(new Event("input"));
}

describe("PaginaDepartamentosLista — erro dentro do diálogo (Corretiva G4)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    vi.mocked(criarDepartamento).mockReset();
  });

  it("Nova Turma: 400 com mensagem fica no topo do diálogo, nada na página, some ao digitar", async () => {
    vi.mocked(criarDepartamento).mockRejectedValue(rejeicao({ mensagem: EM_USO }));
    const wrapper = await montar();

    await wrapper.find('button[aria-label="Nova turma"]').trigger("click");
    await flushPromises();
    digitar("#departamento-nome", "Jovens");
    await flushPromises();

    clicar("turma-dialogo-salvar");
    await flushPromises();
    expect(criarDepartamento).toHaveBeenCalledTimes(1);
    expect(erroDoDialogo()!.textContent).toContain(EM_USO);
    expect(wrapper.text()).not.toContain(EM_USO);

    digitar("#departamento-nome", "Jovens 2");
    await flushPromises();
    expect(erroDoDialogo()).toBeNull();

    wrapper.unmount();
  });

  it("Nova Turma sem nome: erro junto ao campo e a API não é chamada", async () => {
    const wrapper = await montar();

    await wrapper.find('button[aria-label="Nova turma"]').trigger("click");
    await flushPromises();
    clicar("turma-dialogo-salvar");
    await flushPromises();

    expect(document.querySelector('[data-testid="turma-nome-erro"]')!.textContent).toContain(
      "Informe o nome da turma.",
    );
    expect(criarDepartamento).not.toHaveBeenCalled();

    wrapper.unmount();
  });
});

// CSU17 (Gerir Turmas): o filtro da listagem por situação e por busca, a edição pelo
// diálogo e a inativação com confirmação (RF17 a RF19). A gravação na API está no xUnit
// RF17_RF18_TurmaTests; aqui, o que a tela envia.
describe("PaginaDepartamentosLista — filtro, edição e inativação (CSU17)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    vi.mocked(atualizarDepartamento).mockReset();
    vi.mocked(listarDepartamentos).mockClear();
    requererConfirmacao.mockReset();
  });

  function nomesNaTabela(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll("tbody tr td:first-child").map((td) => td.text());
  }

  async function mostrar(wrapper: ReturnType<typeof mount>, rotulo: string) {
    await wrapper.findAll("button").find((b) => b.text() === rotulo)!.trigger("click");
    await flushPromises();
  }

  it("abre só as ativas; Inativas, Todas e a busca filtram a lista", async () => {
    const wrapper = await montar();

    expect(nomesNaTabela(wrapper)).toEqual(["Jovens"]);

    await mostrar(wrapper, "Inativas");
    expect(nomesNaTabela(wrapper)).toEqual(["Adultos"]);

    await mostrar(wrapper, "Todas");
    expect(nomesNaTabela(wrapper)).toEqual(["Adultos", "Jovens"]);

    await wrapper.find('input[placeholder="Buscar turma pelo nome"]').setValue("jov");
    await flushPromises();
    expect(nomesNaTabela(wrapper)).toEqual(["Jovens"]);

    wrapper.unmount();
  });

  it("Editar: o diálogo vem preenchido e Salvar envia o nome novo e recarrega a lista", async () => {
    vi.mocked(atualizarDepartamento).mockResolvedValue(undefined as never);
    const wrapper = await montar();

    await acionarNoMenu(wrapper, "Editar");
    const campo = document.querySelector<HTMLInputElement>("#departamento-nome")!;
    expect(campo.value).toBe("Jovens");

    digitar("#departamento-nome", "Jovens 2027");
    await flushPromises();
    clicar("turma-dialogo-salvar");
    await flushPromises();

    expect(atualizarDepartamento).toHaveBeenCalledWith(7, { Nome: "Jovens 2027", Tipo: "EBD", Ativo: true });
    expect(listarDepartamentos).toHaveBeenCalledTimes(2);
    // Sem desmarcar "Ativa", o Salvar não pede confirmação.
    expect(requererConfirmacao).not.toHaveBeenCalled();

    wrapper.unmount();
  });

  // Testes manuais das telas 8 a 11 (16/12/2026): a situação fica só na ação do ⋮. O diálogo
  // não tem a caixa "Ativa", a turma nova nasce ativa e o Editar mantém a situação.
  it("Nova e Editar sem a caixa Ativa; a turma nova nasce ativa", async () => {
    vi.mocked(criarDepartamento).mockResolvedValue(undefined as never);
    const wrapper = await montar();

    await wrapper.find('button[aria-label="Nova turma"]').trigger("click");
    await flushPromises();
    expect(document.querySelector("#depAtivo")).toBeNull();
    expect(document.querySelector(".p-dialog")!.textContent).not.toContain("Ativa");
    // Nome obrigatório com asterisco e a legenda, como nos outros diálogos (16/12/2026).
    expect(document.querySelector('label[for="departamento-nome"]')!.textContent).toBe("Nome *");
    expect(document.querySelector(".p-dialog")!.textContent).toContain("Campos com * são obrigatórios.");
    digitar("#departamento-nome", "Casais");
    await flushPromises();
    clicar("turma-dialogo-salvar");
    await flushPromises();
    expect(criarDepartamento).toHaveBeenCalledWith({ Nome: "Casais", Tipo: "EBD", Ativo: true });

    await acionarNoMenu(wrapper, "Editar");
    expect(document.querySelector("#depAtivo")).toBeNull();
    expect(document.querySelector('label[for="departamento-nome"]')!.textContent).toBe("Nome *");
    expect(document.querySelector(".p-dialog")!.textContent).toContain("Campos com * são obrigatórios.");
    wrapper.unmount();
  });

  it("Editar a turma inativa mantém a situação e não pede confirmação", async () => {
    vi.mocked(atualizarDepartamento).mockResolvedValue(undefined as never);
    const wrapper = await montar("/departamentos?situacao=inativas");

    await acionarNoMenu(wrapper, "Editar");
    digitar("#departamento-nome", "Adultos 2027");
    await flushPromises();
    clicar("turma-dialogo-salvar");
    await flushPromises();

    expect(requererConfirmacao).not.toHaveBeenCalled();
    expect(atualizarDepartamento).toHaveBeenCalledWith(8, { Nome: "Adultos 2027", Tipo: "EBD", Ativo: false });
    wrapper.unmount();
  });

  it("Inativar pede confirmação e só depois envia a turma como inativa", async () => {
    vi.mocked(atualizarDepartamento).mockResolvedValue(undefined as never);
    const wrapper = await montar();

    await acionarNoMenu(wrapper, "Inativar turma");

    expect(requererConfirmacao).toHaveBeenCalledTimes(1);
    const opcoes = requererConfirmacao.mock.calls[0]![0];
    expect(opcoes.header).toBe("Inativar turma");
    expect(opcoes.message).toBe('Deseja inativar a turma "Jovens"?');
    expect(opcoes.acceptLabel).toBe("Inativar");
    expect(atualizarDepartamento).not.toHaveBeenCalled();

    await opcoes.accept();
    await flushPromises();

    expect(atualizarDepartamento).toHaveBeenCalledWith(7, { Nome: "Jovens", Tipo: "EBD", Ativo: false });
    expect(listarDepartamentos).toHaveBeenCalledTimes(2);

    wrapper.unmount();
  });
});

describe("PaginaDepartamentosLista — situação na URL (quarto grupo)", () => {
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
  it("a situação vem do endereço e volta para ele; a busca por nome não vai para o endereço", async () => {
    const wrapper = await montar("/departamentos?situacao=inativas");
    const filtro = wrapper.findComponent(SelectButton);
    expect(filtro.props("modelValue")).toBe("inativas");

    await wrapper.get('input[placeholder="Buscar turma pelo nome"]').setValue("Jovens");
    await filtro.vm.$emit("update:modelValue", "todas");
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.query).toEqual({ situacao: "todas" });
    wrapper.unmount();
  });
});

// Revisão de usabilidade (13/12/2026), TE1 a TE3: a turma abre pelo nome e pelo botão
// "Abrir turma" no computador e no celular, Inativar fica no ⋮, por último e em vermelho,
// sem coluna Tipo e com a situação no feminino.
describe("PaginaDepartamentosLista — abrir turma e ações (TE1 a TE3)", () => {
  function definirTela(compacta: boolean) {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: compacta, media: query, onchange: null,
        addListener: vi.fn(), removeListener: vi.fn(),
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      })),
    });
  }

  beforeEach(() => {
    document.body.innerHTML = "";
    requererConfirmacao.mockReset();
  });

  afterEach(() => definirTela(false));

  it("computador: título sem Departamentos, colunas Turma, Situação e Ações, nome como link", async () => {
    definirTela(false);
    const wrapper = await montar();

    expect(wrapper.find(".page-header-titulo").text()).toBe("Turmas EBD");
    expect(wrapper.find(".page-header-subtitulo").exists()).toBe(false);
    expect(wrapper.text()).not.toContain("Departamentos");
    expect(wrapper.findAll("thead th").map((th) => th.text())).toEqual(["Turma", "Situação", "Ações"]);
    expect(wrapper.find("tbody").text()).toContain("Ativa");

    const link = wrapper.get('[data-testid="turma-nome-link"]');
    expect(link.attributes("href")).toBe("/departamentos/7");

    await wrapper.get('[data-testid="turma-abrir"]').trigger("click");
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.path).toBe("/departamentos/7");
    wrapper.unmount();
  });

  // Testes manuais e decisão do autor de 14/12/2026: sem os atalhos Alunos, Matérias, Aulas
  // e Atribuições (iam para a mesma página do "Abrir turma"). Na gestão, no computador igual
  // ao celular: Abrir turma e o ⋮ com Editar e Inativar turma (Ativar turma na inativa).
  it("computador: Abrir turma e o ⋮ com Editar e Inativar turma em vermelho, sem os atalhos", async () => {
    definirTela(false);
    const wrapper = await montar("/departamentos?situacao=todas");

    const [inativa, ativa] = wrapper.findAll("tbody tr");
    for (const linha of [inativa!, ativa!]) {
      expect(linha.find('[data-testid="turma-abrir"]').exists()).toBe(true);
      expect(linha.find('[data-testid="turma-editar"]').exists()).toBe(false);
      expect(linha.find('[data-testid="turma-alternar-ativo"]').exists()).toBe(false);
      expect(linha.find('[data-testid="menu-acoes"]').exists()).toBe(true);
    }

    await ativa!.get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    const itens = Array.from(document.querySelectorAll<HTMLElement>(".p-menu-item"));
    expect(itens.map((el) => el.textContent?.trim())).toEqual(["Editar", "Inativar turma"]);
    expect(itens[1]!.classList).toContain("menu-item-perigo");
    for (const atalho of ["Alunos", "Matérias", "Aulas", "Atribuições"]) {
      expect(document.body.textContent).not.toContain(atalho);
    }
    wrapper.unmount();
    document.body.innerHTML = "";

    const outra = await montar("/departamentos?situacao=inativas");
    await outra.get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    const itensInativa = Array.from(document.querySelectorAll<HTMLElement>(".p-menu-item"));
    expect(itensInativa.map((el) => el.textContent?.trim())).toEqual(["Editar", "Ativar turma"]);
    expect(itensInativa[1]!.classList).not.toContain("menu-item-perigo");
    outra.unmount();
  });

  it("celular: cartões com Abrir turma, etiqueta só na Inativa e Editar no ⋮", async () => {
    definirTela(true);
    const wrapper = await montar("/departamentos?situacao=todas");

    expect(wrapper.find("table").exists()).toBe(false);
    const cartoes = wrapper.findAll('[data-testid="turma-cartao"]');
    expect(cartoes.map((c) => c.find(".cartao-item-titulo").text())).toEqual(["Adultos", "Jovens"]);
    expect(cartoes[0]!.text()).toContain("Inativa");
    expect(cartoes[1]!.text()).not.toContain("Ativa");

    await cartoes[1]!.get('[data-testid="turma-abrir"]').trigger("click");
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.path).toBe("/departamentos/7");
    wrapper.unmount();
  });

  it("celular: o ⋮ começa por Editar, que abre o diálogo Editar turma", async () => {
    definirTela(true);
    const wrapper = await montar();

    await wrapper.get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    const rotulos = Array.from(document.querySelectorAll(".p-menu-item")).map((el) => el.textContent?.trim());
    expect(rotulos[0]).toBe("Editar");
    expect(rotulos[rotulos.length - 1]).toBe("Inativar turma");

    itemDoMenu("Editar")!.querySelector<HTMLElement>(".p-menu-item-link")!.click();
    await flushPromises();
    expect(document.querySelector(".p-dialog-title")!.textContent).toBe("Editar turma");
    wrapper.unmount();
  });

  it("Nova turma: diálogo com o título Nova turma, e a busca não procura pelo tipo", async () => {
    definirTela(false);
    const wrapper = await montar();

    await wrapper.get('[data-testid="turma-nova"]').trigger("click");
    await flushPromises();
    expect(document.querySelector(".p-dialog-title")!.textContent).toBe("Nova turma");
    clicar("turma-dialogo-cancelar");
    await flushPromises();

    await wrapper.get('input[placeholder="Buscar turma pelo nome"]').setValue("ebd");
    await flushPromises();
    expect(wrapper.text()).toContain("Nenhuma turma encontrada");
    wrapper.unmount();
  });
});
