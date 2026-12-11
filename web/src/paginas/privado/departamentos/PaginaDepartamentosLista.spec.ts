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

vi.mock("../../../aplicacao/armazenamentos/autenticacaoStore", () => ({
  usarAutenticacaoStore: () => ({ perfil: "Admin", isAdministrativo: true }),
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
    routes: [{ path: "/departamentos", component: PaginaDepartamentosLista }],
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

    await wrapper.find('button[aria-label="Nova Turma"]').trigger("click");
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

    await wrapper.find('button[aria-label="Nova Turma"]').trigger("click");
    await flushPromises();
    clicar("turma-dialogo-salvar");
    await flushPromises();

    expect(document.querySelector('[data-testid="turma-nome-erro"]')!.textContent).toContain(
      "Informe o nome do departamento/turma.",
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

    await wrapper.find('input[placeholder="Buscar por nome ou tipo..."]').setValue("jov");
    await flushPromises();
    expect(nomesNaTabela(wrapper)).toEqual(["Jovens"]);

    wrapper.unmount();
  });

  it("Editar: o diálogo vem preenchido e Salvar envia o nome novo e recarrega a lista", async () => {
    vi.mocked(atualizarDepartamento).mockResolvedValue(undefined as never);
    const wrapper = await montar();

    await wrapper.get('[data-testid="turma-editar"]').trigger("click");
    await flushPromises();
    const campo = document.querySelector<HTMLInputElement>("#departamento-nome")!;
    expect(campo.value).toBe("Jovens");

    digitar("#departamento-nome", "Jovens 2027");
    await flushPromises();
    clicar("turma-dialogo-salvar");
    await flushPromises();

    expect(atualizarDepartamento).toHaveBeenCalledWith(7, { Nome: "Jovens 2027", Tipo: "EBD", Ativo: true });
    expect(listarDepartamentos).toHaveBeenCalledTimes(2);

    wrapper.unmount();
  });

  it("Inativar pede confirmação e só depois envia a turma como inativa", async () => {
    vi.mocked(atualizarDepartamento).mockResolvedValue(undefined as never);
    const wrapper = await montar();

    await wrapper.get('[data-testid="turma-alternar-ativo"]').trigger("click");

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

    await wrapper.get('input[placeholder="Buscar por nome ou tipo..."]').setValue("Jovens");
    await filtro.vm.$emit("update:modelValue", "todas");
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.query).toEqual({ situacao: "todas" });
    wrapper.unmount();
  });
});
