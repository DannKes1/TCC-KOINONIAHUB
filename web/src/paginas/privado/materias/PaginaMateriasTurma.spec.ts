import { flushPromises, mount } from "@vue/test-utils";
import PrimeVue from "primevue/config";
import Tooltip from "primevue/tooltip";
import { ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaMateriasTurma from "./PaginaMateriasTurma.vue";
import type { OpcoesConfirmacao } from "../../../aplicacao/servicos/notificacoes";
import { atualizarMateria, criarMateria } from "../../../aplicacao/servicos/materiasServico";

// Etapa 6.4-C (RF20 / RF24–RF26): no celular a aba Matérias vira cartões — um por
// matéria, "Editar" como ação principal e Ativar/Inativar no ⋮ — e, dentro da
// Página da Turma, criar ou ativar/inativar avisa o cabeçalho para recontar.
const tela = vi.hoisted(() => ({ compacta: true }));
vi.mock("../../../aplicacao/composables/usarTelaCompacta", () => ({
  usarTelaCompacta: () => ref(tela.compacta),
}));

const requireConfirmacao = vi.fn<(opcoes: OpcoesConfirmacao) => void>();
vi.mock("primevue/useconfirm", () => ({
  useConfirm: () => ({ require: requireConfirmacao, close: vi.fn() }),
}));

vi.mock("../../../aplicacao/servicos/departamentosServico", () => ({
  obterDepartamento: vi.fn(async (id: number) => ({ id, nome: "Jovens", tipo: "EBD", ativo: true })),
}));

vi.mock("../../../aplicacao/servicos/materiasServico", () => ({
  listarMaterias: vi.fn(async () => [
    { id: 2, nome: "Antiga", ativo: false, ordemExibicao: 2, departamentoId: 7, nomeDepartamento: "Jovens", criadoEm: "", atualizadoEm: null },
    { id: 1, nome: "Samuel", ativo: true, ordemExibicao: 1, departamentoId: 7, nomeDepartamento: "Jovens", criadoEm: "", atualizadoEm: null },
  ]),
  criarMateria: vi.fn(async () => undefined),
  atualizarMateria: vi.fn(async () => undefined),
}));

async function montar() {
  const recarregarResumo = vi.fn(async () => undefined);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/departamentos/:departamentoId/materias", component: PaginaMateriasTurma }],
  });
  await router.push("/departamentos/7/materias");
  await router.isReady();

  const wrapper = mount({ template: "<RouterView />" }, {
    attachTo: document.body,
    global: {
      plugins: [router, PrimeVue],
      directives: { tooltip: Tooltip },
      provide: { turmaRecarregarResumo: recarregarResumo },
    },
  });
  await flushPromises();
  return { wrapper, recarregarResumo };
}

describe("PaginaMateriasTurma — cartões no celular (6.4-C)", () => {
  beforeEach(() => {
    requireConfirmacao.mockClear();
    vi.mocked(criarMateria).mockClear();
    vi.mocked(atualizarMateria).mockClear();
    document.body.innerHTML = "";
  });

  it("um cartão por matéria, na ordem de exibição, com Editar e o ⋮", async () => {
    const { wrapper } = await montar();

    const cartoes = wrapper.findAll('[data-testid="materia-cartao"]');
    expect(cartoes.map((c) => c.find(".cartao-item-titulo").text())).toEqual(["Samuel", "Antiga"]);
    // Revisão de usabilidade (13/12/2026): etiqueta só na inativa, ordem só no formulário.
    expect(cartoes[0]!.find(".cartao-item-chips").exists()).toBe(false);
    expect(cartoes[0]!.text()).not.toContain("Ordem de exibição");
    expect(cartoes[1]!.text()).toContain("Inativa");
    expect(cartoes[0]!.find('[data-testid="materia-editar"]').exists()).toBe(true);
    // Decisão do autor de 15/12/2026: "Inativar matéria" é de perigo e fica no ⋮ mesmo
    // sendo a única. Na inativa, "Ativar matéria" é ação comum e vira botão direto.
    expect(cartoes[0]!.find('[data-testid="menu-acoes"]').exists()).toBe(true);
    expect(cartoes[0]!.find('[data-testid="materia-alternar-ativo"]').exists()).toBe(false);
    expect(cartoes[1]!.find('[data-testid="menu-acoes"]').exists()).toBe(false);
    expect(cartoes[1]!.get('[data-testid="materia-alternar-ativo"]').text()).toContain("Ativar matéria");
    expect(wrapper.find(".p-datatable").exists()).toBe(false);
    wrapper.unmount();
  });

  it("criar uma matéria pelo diálogo manda o cabeçalho da turma recontar", async () => {
    const { wrapper, recarregarResumo } = await montar();

    const botaoNova = wrapper.findAll("button").find((b) => b.text().includes("Nova matéria"));
    await botaoNova!.trigger("click");
    await flushPromises();

    const campoNome = document.querySelector<HTMLInputElement>(".p-dialog input.p-inputtext");
    expect(campoNome).not.toBeNull();
    campoNome!.value = "Reis";
    campoNome!.dispatchEvent(new Event("input"));
    await flushPromises();

    const criar = Array.from(document.querySelectorAll<HTMLButtonElement>(".p-dialog button"))
      .find((b) => b.textContent?.includes("Salvar"));
    criar!.click();
    await flushPromises();

    expect(criarMateria).toHaveBeenCalledTimes(1);
    expect(vi.mocked(criarMateria).mock.calls[0]![0]).toMatchObject({ Nome: "Reis", DepartamentoId: 7 });
    expect(recarregarResumo).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it("inativar pelo ⋮ confirma, atualiza e manda o cabeçalho recontar", async () => {
    const { wrapper, recarregarResumo } = await montar();

    await wrapper.findAll('[data-testid="materia-cartao"]')[0]!.get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    Array.from(document.querySelectorAll<HTMLElement>(".p-menu-item"))
      .find((el) => el.textContent?.includes("Inativar matéria"))!
      .querySelector<HTMLElement>(".p-menu-item-link")!
      .click();
    await flushPromises();

    const opcoes = requireConfirmacao.mock.calls[requireConfirmacao.mock.calls.length - 1]![0];
    expect(opcoes.header).toBe("Inativar matéria");
    await opcoes.accept!();
    await flushPromises();

    expect(atualizarMateria).toHaveBeenCalledWith(1, expect.objectContaining({ Ativo: false }));
    expect(recarregarResumo).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  // Corretiva G4: o erro de regra da API aparece dentro do diálogo, nunca no topo da
  // página, e some ao alterar um campo; nome vazio fica junto ao campo, sem toast.
  it("criar com 400 da API: aviso no topo do diálogo, nada na página, some ao digitar", async () => {
    const EM_USO = "Já existe uma matéria com este nome nesta turma.";
    vi.mocked(criarMateria).mockRejectedValueOnce({ response: { status: 400, data: { mensagem: EM_USO } } });
    const { wrapper, recarregarResumo } = await montar();

    await wrapper.findAll("button").find((b) => b.text().includes("Nova matéria"))!.trigger("click");
    await flushPromises();
    const campoNome = document.querySelector<HTMLInputElement>("#materia-nome")!;
    campoNome.value = "Reis";
    campoNome.dispatchEvent(new Event("input"));
    await flushPromises();

    document.querySelector<HTMLButtonElement>('[data-testid="materia-dialogo-salvar"]')!.click();
    await flushPromises();

    expect(criarMateria).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-testid="materia-dialogo-erro"]')!.textContent).toContain(EM_USO);
    expect(wrapper.text()).not.toContain(EM_USO);
    expect(recarregarResumo).not.toHaveBeenCalled();

    campoNome.value = "Reis 2";
    campoNome.dispatchEvent(new Event("input"));
    await flushPromises();
    expect(document.querySelector('[data-testid="materia-dialogo-erro"]')).toBeNull();

    wrapper.unmount();
  });

  it("criar sem nome: erro junto ao campo e a API não é chamada", async () => {
    const { wrapper } = await montar();

    await wrapper.findAll("button").find((b) => b.text().includes("Nova matéria"))!.trigger("click");
    await flushPromises();
    document.querySelector<HTMLButtonElement>('[data-testid="materia-dialogo-salvar"]')!.click();
    await flushPromises();

    expect(document.querySelector('[data-testid="materia-nome-erro"]')!.textContent).toContain("Informe o nome da matéria.");
    expect(criarMateria).not.toHaveBeenCalled();

    wrapper.unmount();
  });
});

// Revisão de usabilidade (13/12/2026), desenho 6.2: no computador, Ordem como primeira
// coluna, etiqueta só na matéria inativa, "Editar" com rótulo e Inativar no ⋮, em vermelho.
describe("PaginaMateriasTurma — tabela no computador", () => {
  beforeAll(() => {
    tela.compacta = false;
  });
  afterAll(() => {
    tela.compacta = true;
  });
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("colunas Ordem, Matéria e Ações; Editar com rótulo, Inativar no ⋮ e Ativar como botão", async () => {
    const { wrapper } = await montar();

    expect(wrapper.findAll("thead th").map((th) => th.text().trim())).toEqual(["Ordem", "Matéria", "Ações"]);
    const linhas = wrapper.findAll("tbody tr");
    // A etiqueta fica ao lado do nome (o botão "Inativar matéria" também contém "Inativa").
    expect(linhas[0]!.get(".materia-nome").text()).not.toContain("Inativa");
    expect(linhas[1]!.get(".materia-nome").text()).toContain("Inativa");
    expect(linhas[0]!.get('[data-testid="materia-editar"]').text()).toContain("Editar");

    // Decisão do autor de 15/12/2026: na ativa, Editar e o ⋮ com "Inativar matéria" em
    // vermelho. Na inativa, Editar e o botão direto "Ativar matéria", sem vermelho.
    expect(linhas[0]!.find('[data-testid="materia-alternar-ativo"]').exists()).toBe(false);
    await linhas[0]!.get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    const itens = Array.from(document.querySelectorAll<HTMLElement>(".p-menu-item"));
    expect(itens.map((el) => el.textContent?.trim())).toEqual(["Inativar matéria"]);
    expect(itens[0]!.classList).toContain("menu-item-perigo");

    expect(linhas[1]!.find('[data-testid="menu-acoes"]').exists()).toBe(false);
    const ativar = linhas[1]!.get('[data-testid="materia-alternar-ativo"]');
    expect(ativar.text()).toContain("Ativar matéria");
    expect(ativar.classes()).not.toContain("p-button-danger");
    wrapper.unmount();
  });
});

// Revisão de usabilidade (13/12/2026), R2-MA1: título com o verbo, legenda, posição explicada
// e a caixa Ativa só na edição.
describe("PaginaMateriasTurma — diálogo", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  // Testes manuais das telas 8 a 11 (16/12/2026): nem a Editar matéria tem a caixa Ativa; a
  // situação fica no ⋮ ("Inativar matéria") e no botão "Ativar matéria".
  it("Nova matéria e Editar matéria sem a caixa Ativa", async () => {
    const { wrapper } = await montar();
    await wrapper.findAll("button").find((b) => b.text().includes("Nova matéria"))!.trigger("click");
    await flushPromises();
    expect(document.querySelector(".p-dialog-title")!.textContent).toBe("Nova matéria");
    expect(document.querySelector("#matAtivo")).toBeNull();
    expect(document.querySelector('label[for="materia-ordem-exibicao"]')!.textContent).toBe("Posição na lista");
    expect(document.querySelector('[data-testid="materia-ordem-dica"]')!.textContent).toBe("1 aparece primeiro.");
    expect(document.querySelector('[data-testid="materia-dialogo-salvar"]')!.textContent).toContain("Salvar");
    wrapper.unmount();

    document.body.innerHTML = "";
    const editar = await montar();
    await editar.wrapper.get('[data-testid="materia-editar"]').trigger("click");
    await flushPromises();
    expect(document.querySelector(".p-dialog-title")!.textContent).toBe("Editar matéria");
    expect(document.querySelector("#matAtivo")).toBeNull();
    expect(document.querySelector(".p-dialog")!.textContent).not.toContain("Ativa");
    editar.wrapper.unmount();
  });
});

// Testes manuais das telas 8 a 11 (16/12/2026): sem a caixa Ativa, o Editar mantém a situação
// que a matéria já tinha e não pede confirmação.
describe("PaginaMateriasTurma — Editar mantém a situação", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    requireConfirmacao.mockReset();
    vi.mocked(atualizarMateria).mockClear();
  });

  it("Editar a matéria inativa envia Ativo false, sem confirmação", async () => {
    const { wrapper } = await montar();
    await wrapper.findAll('[data-testid="materia-editar"]')[1]!.trigger("click");
    await flushPromises();
    document.querySelector<HTMLButtonElement>('[data-testid="materia-dialogo-salvar"]')!.click();
    await flushPromises();

    expect(requireConfirmacao).not.toHaveBeenCalled();
    expect(atualizarMateria).toHaveBeenCalledWith(2, expect.objectContaining({ Nome: "Antiga", Ativo: false }));
    wrapper.unmount();
  });
});

