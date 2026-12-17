import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import PrimeVue from "primevue/config";
import Calendar from "primevue/calendar";
import Dropdown from "primevue/dropdown";
import Tooltip from "primevue/tooltip";
import { ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaMatriculasTurma from "./PaginaMatriculasTurma.vue";
import type { OpcoesConfirmacao } from "../../../aplicacao/servicos/notificacoes";
import {
  listarAlunosDaTurma,
  listarPessoasDisponiveisDaTurma,
  matricular,
  removerMatricula,
  corrigirDataEntrada,
} from "../../../aplicacao/servicos/matriculasServico";
import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";
import { diaIso } from "../../../aplicacao/dominio/dataEntrada";
import { listarHistoricoPresencasDaPessoa } from "../../../aplicacao/servicos/presencasPessoaServico";

// Etapa 6.4-C (RF20 / RF27–RF28): no celular a aba Alunos vira cartões — um por
// matrícula, "Responsáveis" como ação principal, "Inativar matrícula" no ⋮ (só com
// matrícula ativa) — e, dentro da Página da Turma, inativar avisa o cabeçalho para
// recontar os alunos ativos (`turmaRecarregarResumo`). Entrega G: a aba abre com as
// matrículas ativas; o filtro (busca por nome e situação) é só no cliente.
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

vi.mock("../../../aplicacao/servicos/matriculasServico", () => ({
  listarAlunosDaTurma: vi.fn(async () => [
    { matriculaId: 1, pessoaId: 10, nome: "Bia", statusPessoa: "Ativo", matriculaAtiva: true, dataMatricula: "", dataSaida: null },
    { matriculaId: 2, pessoaId: 11, nome: "Ana", statusPessoa: "Ativo", matriculaAtiva: true, dataMatricula: "", dataSaida: null },
    { matriculaId: 3, pessoaId: 12, nome: "Caio", statusPessoa: "Inativo", matriculaAtiva: false, dataMatricula: "", dataSaida: "2026-06-01T12:00:00Z" },
  ]),
  listarPessoasDisponiveisDaTurma: vi.fn(async () => []),
  matricular: vi.fn(async () => undefined),
  removerMatricula: vi.fn(async () => undefined),
  corrigirDataEntrada: vi.fn(async () => undefined),
}));

// RNF 27.7: aulas da turma para o aviso de quantas Em aberto passam a incluir o aluno.
// Datas relativas a hoje: duas Em aberto (5 e 10 dias atrás) e uma Consolidada (7).
function diasAtras(dias: number) {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - dias);
}
vi.mock("../../../aplicacao/servicos/aulasServico", () => ({
  listarAulasPorDepartamento: vi.fn(async () => [
    { id: 1, data: diasAtras(10).toISOString(), situacao: "EmAberto" },
    { id: 2, data: diasAtras(7).toISOString(), situacao: "Consolidada" },
    { id: 3, data: diasAtras(5).toISOString(), situacao: "EmAberto" },
  ]),
}));

vi.mock("../../../aplicacao/servicos/parentescosServico", () => ({
  listarParentescosDaPessoa: vi.fn(async () => []),
}));

// Corretiva da 7.3 (CSU14): o histórico do aluno abre pelo ⋮ e carrega pela rota
// da pessoa (RNF 34.3), com um registro de aula Consolidada para os totais. Ajuste B2:
// o segundo registro é de outra turma (8) e não pode aparecer na aba Alunos da turma 7.
vi.mock("../../../aplicacao/servicos/presencasPessoaServico", () => ({
  listarHistoricoPresencasDaPessoa: vi.fn(async () => [
    { aulaId: 1, dataAula: "2026-10-05T12:00:00Z", departamentoId: 7, departamentoNome: "Jovens", materiaId: 1, materiaNome: "Gênesis", presente: true, observacao: null, situacaoAula: "Consolidada" },
    { aulaId: 2, dataAula: "2026-10-12T12:00:00Z", departamentoId: 8, departamentoNome: "Adultos", materiaId: 2, materiaNome: "Êxodo", presente: false, observacao: null, situacaoAula: "Consolidada" },
  ]),
}));

// Troca a situação do filtro pelo próprio componente (o Select do PrimeVue não abre
// a lista no jsdom).
async function filtrarMatriculas(wrapper: ReturnType<typeof mount>, valor: string) {
  const select = wrapper.findAllComponents(Dropdown).find((c) => c.attributes("data-testid") === "alunos-filtro-situacao");
  expect(select).toBeDefined();
  await select!.vm.$emit("update:modelValue", valor);
  await flushPromises();
}

let roteadorAtual: ReturnType<typeof createRouter>;

async function montar(endereco = "/departamentos/7/matriculas", perfil = "Admin") {
  const recarregarResumo = vi.fn(async () => undefined);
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
    routes: [{ path: "/departamentos/:departamentoId/matriculas", component: PaginaMatriculasTurma }],
  });
  await router.push(endereco);
  roteadorAtual = router;
  await router.isReady();

  const wrapper = mount({ template: "<RouterView />" }, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router, PrimeVue],
      directives: { tooltip: Tooltip },
      provide: { turmaRecarregarResumo: recarregarResumo },
    },
  });
  await flushPromises();
  return { wrapper, recarregarResumo };
}

describe("PaginaMatriculasTurma — cartões no celular (6.4-C)", () => {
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
    requireConfirmacao.mockClear();
    vi.mocked(removerMatricula).mockClear();
    document.body.innerHTML = "";
  });

  it("abre com as matrículas ativas; busca por nome e situação filtram no cliente (Entrega G)", async () => {
    const { wrapper } = await montar();
    const titulos = () => wrapper.findAll('[data-testid="aluno-cartao"]').map((c) => c.find(".cartao-item-titulo").text());

    expect(titulos()).toEqual(["Ana", "Bia"]);

    await filtrarMatriculas(wrapper, "inativas");
    expect(titulos()).toEqual(["Caio"]);

    await filtrarMatriculas(wrapper, "todas");
    expect(titulos()).toEqual(["Ana", "Bia", "Caio"]);

    await wrapper.find('[data-testid="alunos-filtro-busca"]').setValue("bi");
    await flushPromises();
    expect(titulos()).toEqual(["Bia"]);

    await wrapper.find('[data-testid="alunos-filtro-busca"]').setValue("zzz");
    await flushPromises();
    expect(titulos()).toEqual([]);
    expect(wrapper.text()).toContain("Nenhum aluno encontrado para os filtros aplicados.");

    wrapper.unmount();
  });

  it("um cartão por aluno, em ordem alfabética, com Responsáveis e o ⋮", async () => {
    const { wrapper } = await montar();
    await filtrarMatriculas(wrapper, "todas");

    const cartoes = wrapper.findAll('[data-testid="aluno-cartao"]');
    expect(cartoes.map((c) => c.find(".cartao-item-titulo").text())).toEqual(["Ana", "Bia", "Caio"]);
    expect(cartoes[0]!.find('[data-testid="aluno-responsaveis"]').exists()).toBe(true);
    // Revisão de usabilidade (13/12/2026): etiqueta só para o que foge do normal.
    expect(cartoes[0]!.find(".cartao-item-chips").exists()).toBe(false);
    // Testes manuais das telas 4 e 5 (16/12/2026): etiqueta "Inativa" e a data de saída.
    expect(cartoes[2]!.get(".cartao-item-chips").text()).toContain("Inativa");
    expect(cartoes[2]!.get('[data-testid="aluno-saida"]').text()).toBe("Saiu em 01/06/2026");
    expect(cartoes[0]!.find('[data-testid="aluno-saida"]').exists()).toBe(false);
    expect(cartoes[2]!.text()).toContain("Pessoa inativa");
    // O ⋮ aparece em todo cartão: o histórico vale também para a matrícula inativa
    // (7.3); "Inativar matrícula" continua só na ativa (conferido no caso abaixo).
    expect(cartoes[0]!.find('[data-testid="menu-acoes"]').exists()).toBe(true);
    // Matrícula inativa: só o histórico, como botão direto com o rótulo curto "Histórico" e o
    // nome acessível inteiro (testes manuais de 16/12/2026).
    expect(cartoes[2]!.find('[data-testid="menu-acoes"]').exists()).toBe(false);
    const historico = cartoes[2]!.get('[data-testid="aluno-historico"]');
    expect(historico.text()).toBe("Histórico");
    expect(historico.attributes("aria-label")).toBe("Histórico de presenças");
    expect(wrapper.find(".p-datatable").exists()).toBe(false);
    wrapper.unmount();
  });

  it("Histórico de presenças pelo botão abre o diálogo e carrega pela pessoa do aluno (CSU14)", async () => {
    const { wrapper } = await montar();
    await filtrarMatriculas(wrapper, "todas");

    // Matrícula inativa (Caio): só o histórico, sem "Inativar matrícula", como botão direto.
    const caio = wrapper.findAll('[data-testid="aluno-cartao"]')[2]!;
    expect(caio.text()).not.toContain("Inativar matrícula");
    await caio.get('[data-testid="aluno-historico"]').trigger("click");
    await flushPromises();

    expect(listarHistoricoPresencasDaPessoa).toHaveBeenCalledWith(12);
    const dialogo = document.querySelector('[data-testid="historico-dialogo"]');
    expect(dialogo).not.toBeNull();
    expect(dialogo!.textContent).toContain("Caio");
    expect(dialogo!.querySelector('[data-testid="historico-consolidadas"]')!.textContent?.trim()).toBe("1");
    expect(dialogo!.querySelectorAll('[data-testid="historico-cartao"]')).toHaveLength(1);
    expect(dialogo!.textContent).not.toContain("Adultos");
    expect(dialogo!.querySelector('[data-testid="historico-recorte-turma"]')).not.toBeNull();
    wrapper.unmount();
  });

  it("inativar pelo ⋮ confirma, inativa (RF29: data de saída, presenças preservadas) e manda o cabeçalho da turma recontar", async () => {
    const { wrapper, recarregarResumo } = await montar();

    await wrapper.findAll('[data-testid="aluno-cartao"]')[0]!.get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    const remover = Array.from(document.querySelectorAll<HTMLElement>(".p-menu-item-link, .p-menuitem-link"))
      .find((el) => el.textContent?.includes("Inativar matrícula"));
    expect(remover).toBeDefined();
    remover!.click();
    await flushPromises();

    const opcoes = requireConfirmacao.mock.calls[requireConfirmacao.mock.calls.length - 1]![0];
    expect(opcoes.header).toBe("Inativar matrícula");
    expect(opcoes.acceptLabel).toBe("Inativar");
    expect(opcoes.message).toContain("Ana");
    // Quarto grupo: depois de inativar, Ana volta às pessoas disponíveis para matrícula.
    vi.mocked(listarPessoasDisponiveisDaTurma).mockClear();
    vi.mocked(listarAlunosDaTurma).mockClear();
    await opcoes.accept!();
    await flushPromises();

    expect(removerMatricula).toHaveBeenCalledWith(7, 2);
    expect(recarregarResumo).toHaveBeenCalledTimes(1);
    expect(listarAlunosDaTurma).toHaveBeenCalledWith(7);
    expect(listarPessoasDisponiveisDaTurma).toHaveBeenCalledWith(7);
    wrapper.unmount();
  });

  it("Matricular com sucesso recarrega também as pessoas disponíveis (quarto grupo)", async () => {
    vi.mocked(listarPessoasDisponiveisDaTurma).mockResolvedValueOnce([
      { id: 20, nome: "Dani", email: null, situacao: "Ativo", possuiConta: false } as any,
    ]);
    const { wrapper, recarregarResumo } = await montar();

    await wrapper.find('button[aria-label="Matricular"]').trigger("click");
    await flushPromises();
    wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "matricula-pessoa")!
      .vm.$emit("update:modelValue", 20);
    await flushPromises();

    vi.mocked(listarPessoasDisponiveisDaTurma).mockClear();
    vi.mocked(listarAlunosDaTurma).mockClear();
    document.querySelector<HTMLButtonElement>('[data-testid="matricula-dialogo-salvar"]')!.click();
    await flushPromises();

    expect(matricular).toHaveBeenCalledWith(7, { PessoaId: 20, Observacao: null });
    expect(listarAlunosDaTurma).toHaveBeenCalledWith(7);
    expect(listarPessoasDisponiveisDaTurma).toHaveBeenCalledWith(7);
    expect(recarregarResumo).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  // Corretiva G4: a validação local fica junto ao campo (sem toast) e o erro de regra da
  // API aparece dentro do diálogo, nunca no topo da página, e some ao alterar um campo.
  it("Matricular: pessoa obrigatória junto ao campo; 400 da API no topo do diálogo, nada na página", async () => {
    const JA_MATRICULADA = "Esta pessoa já está matriculada (ativa) neste departamento.";
    vi.mocked(listarPessoasDisponiveisDaTurma).mockResolvedValueOnce([
      { id: 20, nome: "Dani", email: null, situacao: "Ativo", possuiConta: false } as any,
    ]);
    vi.mocked(matricular).mockRejectedValueOnce({ response: { status: 400, data: { mensagem: JA_MATRICULADA } } });
    const { wrapper, recarregarResumo } = await montar();

    await wrapper.find('button[aria-label="Matricular"]').trigger("click");
    await flushPromises();

    const salvar = () => document.querySelector<HTMLButtonElement>('[data-testid="matricula-dialogo-salvar"]')!.click();
    salvar();
    await flushPromises();
    expect(matricular).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="matricula-pessoa-erro"]')!.textContent)
      .toContain("Selecione uma pessoa para matricular.");

    wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "matricula-pessoa")!
      .vm.$emit("update:modelValue", 20);
    await flushPromises();
    expect(document.querySelector('[data-testid="matricula-pessoa-erro"]')).toBeNull();

    salvar();
    await flushPromises();
    expect(matricular).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-testid="matricula-dialogo-erro"]')!.textContent).toContain(JA_MATRICULADA);
    expect(wrapper.text()).not.toContain(JA_MATRICULADA);
    expect(recarregarResumo).not.toHaveBeenCalled();

    const observacao = document.querySelector<HTMLInputElement>("#matricula-observacao")!;
    observacao.value = "Transferido";
    observacao.dispatchEvent(new Event("input"));
    await flushPromises();
    expect(document.querySelector('[data-testid="matricula-dialogo-erro"]')).toBeNull();

    wrapper.unmount();
  });
});

describe("PaginaMatriculasTurma — situação na URL (quarto grupo)", () => {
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
  it("a situação da matrícula vem do endereço e volta para ele; a busca por nome não vai para o endereço", async () => {
    const { wrapper } = await montar("/departamentos/7/matriculas?situacao=inativas");
    const filtro = wrapper.findAllComponents(Dropdown).find((d) => d.attributes("data-testid") === "alunos-filtro-situacao")!;
    expect(filtro.props("modelValue")).toBe("inativas");

    await wrapper.get('[data-testid="alunos-filtro-busca"]').setValue("Ana");
    await filtro.vm.$emit("update:modelValue", "todas");
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.query).toEqual({ situacao: "todas" });
    wrapper.unmount();
  });
});

// RF27 / CSU12 (RNFs 27.4 a 27.7): data de entrada ao matricular e "Corrigir data de entrada"
// no ⋮, só para a gestão, com o aviso de quantas aulas Em aberto passam a incluir o aluno.
describe("PaginaMatriculasTurma — data de entrada (RF27)", () => {
  beforeAll(() => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false, media: query, onchange: null,
        addListener: vi.fn(), removeListener: vi.fn(),
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      })),
    });
  });

  beforeEach(() => {
    vi.mocked(matricular).mockClear();
    vi.mocked(corrigirDataEntrada).mockClear();
    vi.mocked(listarPessoasDisponiveisDaTurma).mockClear();
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  const DANI = { id: 20, nome: "Dani", email: null, situacao: "Ativo", possuiConta: false } as any;

  function calendario(wrapper: ReturnType<typeof mount>, inputId: string) {
    return wrapper.findAllComponents(Calendar).find((c) => c.props("inputId") === inputId);
  }

  async function abrirMenuDoPrimeiroCartao(wrapper: ReturnType<typeof mount>) {
    await wrapper.findAll('[data-testid="aluno-cartao"]')[0]!.get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    return Array.from(document.querySelectorAll<HTMLElement>(".p-menu-item-link, .p-menuitem-link"));
  }

  it("gestão: a data de entrada vai como dia civil e o aviso conta as aulas Em aberto que passam a incluir o aluno", async () => {
    vi.mocked(listarPessoasDisponiveisDaTurma).mockResolvedValueOnce([DANI]);
    const { wrapper } = await montar();

    await wrapper.find('button[aria-label="Matricular"]').trigger("click");
    await flushPromises();
    wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "matricula-pessoa")!
      .vm.$emit("update:modelValue", 20);
    calendario(wrapper, "matricula-data-entrada")!.vm.$emit("update:modelValue", diasAtras(20));
    await flushPromises();

    expect(document.querySelector('[data-testid="matricula-aulas-incluidas"]')!.textContent)
      .toContain("2 aulas Em aberto passam a incluir o aluno");

    document.querySelector<HTMLButtonElement>('[data-testid="matricula-dialogo-salvar"]')!.click();
    await flushPromises();
    expect(matricular).toHaveBeenCalledWith(7, { PessoaId: 20, Observacao: null, DataEntrada: diaIso(diasAtras(20)) });
    wrapper.unmount();
  });

  it("Professor: sem o campo de data de entrada e sem Corrigir no ⋮; matricula com a data do registro", async () => {
    vi.mocked(listarPessoasDisponiveisDaTurma).mockResolvedValueOnce([DANI]);
    const { wrapper } = await montar(undefined, "Professor");

    const itens = await abrirMenuDoPrimeiroCartao(wrapper);
    expect(itens.some((el) => el.textContent?.includes("Inativar matrícula"))).toBe(true);
    expect(itens.some((el) => el.textContent?.includes("Corrigir data de entrada"))).toBe(false);
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));

    await wrapper.find('button[aria-label="Matricular"]').trigger("click");
    await flushPromises();
    expect(calendario(wrapper, "matricula-data-entrada")).toBeUndefined();
    wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "matricula-pessoa")!
      .vm.$emit("update:modelValue", 20);
    await flushPromises();
    document.querySelector<HTMLButtonElement>('[data-testid="matricula-dialogo-salvar"]')!.click();
    await flushPromises();
    expect(matricular).toHaveBeenCalledWith(7, { PessoaId: 20, Observacao: null });
    wrapper.unmount();
  });

  it("Corrigir data de entrada pelo ⋮: aviso das aulas, envio do dia e listas recarregadas; recusa da API no diálogo", async () => {
    vi.mocked(listarAlunosDaTurma).mockResolvedValueOnce([
      { matriculaId: 2, pessoaId: 11, nome: "Ana", statusPessoa: "Ativo", matriculaAtiva: true, dataMatricula: new Date().toISOString(), dataSaida: null },
    ]);
    const { wrapper } = await montar();

    const corrigir = (await abrirMenuDoPrimeiroCartao(wrapper)).find((el) => el.textContent?.includes("Corrigir data de entrada"));
    expect(corrigir).toBeDefined();
    corrigir!.click();
    await flushPromises();
    expect(document.body.textContent).toContain("Ana: entrada atual em");

    calendario(wrapper, "correcao-data-entrada")!.vm.$emit("update:modelValue", diasAtras(12));
    await flushPromises();
    expect(document.querySelector('[data-testid="correcao-aulas-incluidas"]')!.textContent)
      .toContain("2 aulas Em aberto passam a incluir o aluno");

    // Recusa da API: a mensagem fica no diálogo, que continua aberto.
    const MENSAGEM = "A nova data deixaria de fora o registro do aluno na aula de 01/12/2026.";
    vi.mocked(corrigirDataEntrada).mockRejectedValueOnce({ response: { status: 400, data: { mensagem: MENSAGEM } } });
    document.querySelector<HTMLButtonElement>('[data-testid="correcao-entrada-salvar"]')!.click();
    await flushPromises();
    expect(document.querySelector('[data-testid="correcao-entrada-erro"]')!.textContent).toContain(MENSAGEM);

    // Aceita: envia o dia civil e recarrega as listas.
    calendario(wrapper, "correcao-data-entrada")!.vm.$emit("update:modelValue", diasAtras(12));
    await flushPromises();
    document.querySelector<HTMLButtonElement>('[data-testid="correcao-entrada-salvar"]')!.click();
    await flushPromises();
    expect(corrigirDataEntrada).toHaveBeenLastCalledWith(7, 2, diaIso(diasAtras(12)));
    expect(listarPessoasDisponiveisDaTurma).toHaveBeenCalledWith(7);
    expect(document.querySelector('[data-testid="correcao-entrada-salvar"]')).toBeNull();
    wrapper.unmount();
  });

  it("matrícula gravada e recarga das listas com falha: aviso na página, com o diálogo já fechado", async () => {
    vi.mocked(listarPessoasDisponiveisDaTurma).mockResolvedValueOnce([DANI]);
    const { wrapper } = await montar();

    await wrapper.find('button[aria-label="Matricular"]').trigger("click");
    await flushPromises();
    wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "matricula-pessoa")!
      .vm.$emit("update:modelValue", 20);
    await flushPromises();

    vi.mocked(listarPessoasDisponiveisDaTurma).mockRejectedValueOnce(new Error("rede"));
    document.querySelector<HTMLButtonElement>('[data-testid="matricula-dialogo-salvar"]')!.click();
    await flushPromises();

    expect(matricular).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-testid="matricula-dialogo-salvar"]')).toBeNull();
    expect(wrapper.text()).toContain("A operação foi gravada, mas não foi possível atualizar a lista. Use Recarregar.");
    wrapper.unmount();
  });
});

// Revisão de usabilidade (13/12/2026), AL2 e desenho 6.1: no computador, "Responsáveis"
// com rótulo e o ⋮ com Histórico, Corrigir data de entrada e Inativar matrícula por
// último, em vermelho. Saem as colunas "Status da Pessoa" e "Matrícula ativa".
describe("PaginaMatriculasTurma — tabela no computador", () => {
  beforeAll(() => {
    tela.compacta = false;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
    });
  });
  afterAll(() => {
    tela.compacta = true;
  });
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  const cabecalhos = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll("thead th").map((th) => th.text().trim());

  it("colunas Aluno, Entrada e Ações, com a situação da matrícula só fora do filtro Ativas", async () => {
    const { wrapper } = await montar();
    expect(cabecalhos(wrapper)).toEqual(["Aluno", "Entrada", "Ações"]);

    await filtrarMatriculas(wrapper, "todas");
    expect(cabecalhos(wrapper)).toEqual(["Aluno", "Entrada", "Situação da matrícula", "Ações"]);
    const linhaCaio = wrapper.findAll("tbody tr").find((tr) => tr.text().includes("Caio"))!;
    expect(linhaCaio.text()).toContain("Pessoa inativa");
    expect(linhaCaio.text()).toContain("Inativa");
    // Testes manuais das telas 4 e 5 (16/12/2026): abaixo da etiqueta, a data de saída, na
    // mesma coluna (sem coluna Saída). A matrícula ativa não tem data.
    const situacaoCaio = linhaCaio.get(".aluno-situacao");
    expect(situacaoCaio.text()).toContain("Inativa");
    expect(situacaoCaio.get('[data-testid="aluno-saida"]').text()).toBe("Saiu em 01/06/2026");
    const linhaAna = wrapper.findAll("tbody tr").find((tr) => tr.text().includes("Ana"))!;
    expect(linhaAna.find('[data-testid="aluno-saida"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("Responsáveis com rótulo e o ⋮ com Inativar matrícula por último, em vermelho", async () => {
    const { wrapper } = await montar();
    const linha = wrapper.findAll("tbody tr")[0]!;
    expect(linha.get('[data-testid="aluno-responsaveis"]').text()).toContain("Responsáveis");

    await linha.get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    const itens = Array.from(document.querySelectorAll<HTMLElement>(".p-menu-item"));
    expect(itens.map((el) => el.textContent?.trim())).toEqual([
      "Histórico de presenças",
      "Corrigir data de entrada",
      "Inativar matrícula",
    ]);
    expect(itens[2]!.classList.contains("menu-item-perigo")).toBe(true);
    wrapper.unmount();
  });
});


// Revisão de usabilidade (13/12/2026), R2-MT1 e decisão G: o exemplo da observação não sugere
// matricular visitante, e o obrigatório tem asterisco com a legenda.
describe("PaginaMatriculasTurma — diálogo Matricular", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("legenda, Pessoa com asterisco e o exemplo novo da observação", async () => {
    const { wrapper } = await montar();
    await wrapper.find('button[aria-label="Matricular"]').trigger("click");
    await flushPromises();
    expect(document.querySelector('[data-testid="legenda-obrigatorio"]')).not.toBeNull();
    expect(document.querySelector("#matricula-pessoa-rotulo")!.textContent).toBe("Pessoa *");
    expect(document.querySelector<HTMLInputElement>("#matricula-observacao")!.placeholder).toBe(
      "Ex.: veio da turma de Jovens",
    );
    wrapper.unmount();
  });
});
