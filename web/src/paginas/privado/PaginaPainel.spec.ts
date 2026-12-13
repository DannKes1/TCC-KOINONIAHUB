import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import PrimeVue from "primevue/config";
import Tooltip from "primevue/tooltip";
import { ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaPainel from "./PaginaPainel.vue";
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import { listarMinhasTurmas, type MinhaTurmaVM } from "../../aplicacao/servicos/meusDadosServico";

// RF3: o perfil define o painel. Gestão (Grupo 6a), Professor (Grupo 6b) e usuário comum
// (Grupo 6c) têm componente próprio, com spec próprio (PainelGestao.spec, PainelProfessor.spec
// e PainelAluno.spec); aqui se confere qual painel cada perfil recebe. Serviços simulados.
const compacta = ref(true);
vi.mock("../../aplicacao/composables/usarTelaCompacta", () => ({
  usarTelaCompacta: () => compacta,
}));

vi.mock("../../aplicacao/servicos/presencasPessoaServico", () => ({
  listarHistoricoPresencasDaPessoa: vi.fn(async () => []),
}));

vi.mock("../../aplicacao/servicos/meusDadosServico", () => ({
  listarMinhasTurmas: vi.fn(),
}));

vi.mock("../../aplicacao/servicos/relatoriosServico", () => ({
  obterPainelGestao: vi.fn(async () => ({
    dataInicio: "2026-09-13",
    dataFim: "2026-12-12",
    limiarAtencao: 75,
    limiarCritico: 50,
    faltasConsecutivasCritico: 3,
    turmasAtivas: 2,
    alunosMatriculados: 30,
    alunosEmAtencao: 0,
    alunosCriticos: 0,
    aulasEmAberto: 0,
    aulasPendentesFechamento: 0,
    aulasPendentes: [],
    ultimoDia: null,
    chamadasPendentes: [],
    turmas: [],
  })),
}));

function turma(
  departamentoId: number,
  nome: string,
  vinculo: string,
  ativo = true,
  matriculado = vinculo === "Aluno",
): MinhaTurmaVM {
  return { departamentoId, nome, tipo: "EBD", ativo, vinculo, matriculado, responsavel: null };
}

async function montar(perfil: string, turmasDaConta: MinhaTurmaVM[] | Error) {
  if (turmasDaConta instanceof Error) vi.mocked(listarMinhasTurmas).mockRejectedValue(turmasDaConta);
  else vi.mocked(listarMinhasTurmas).mockResolvedValue(turmasDaConta);

  const pinia = createPinia();
  setActivePinia(pinia);
  usarAutenticacaoStore().entrar({
    ExpiraEm: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    UsuarioId: 1,
    EmailUsuario: `${perfil.toLowerCase()}@teste.com`,
    Perfil: perfil,
    IgrejaId: 1,
    PessoaId: 1,
  });

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:pathMatch(.*)*", component: { template: "<div />" } }],
  });
  await router.push("/");
  await router.isReady();

  const wrapper = mount(PaginaPainel, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router, PrimeVue],
      directives: { tooltip: Tooltip },
      stubs: {
        PainelProfessor: { template: '<div data-testid="painel-professor-stub" />' },
        PainelAluno: { template: '<div data-testid="painel-aluno-stub" />' },
      },
    },
  });
  await flushPromises();
  return { wrapper, router };
}

describe("PaginaPainel — o perfil define o painel (RF3)", () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = "";
    compacta.value = true;
    vi.mocked(listarMinhasTurmas).mockClear();
  });

  it("o perfil de gestão recebe o Painel da gestão, sem Turmas em que sou aluno(a) (Grupo 6a)", async () => {
    const { wrapper } = await montar("Admin", [turma(7, "Jovens", "Aluno")]);

    expect(wrapper.find('[data-testid="painel-gestao"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="painel-professor-stub"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="painel-aluno-stub"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain("Turmas em que sou aluno(a)");
    expect(listarMinhasTurmas).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("o Professor recebe o Painel do Professor, sem o da gestão nem o do usuário (Grupo 6b)", async () => {
    const { wrapper } = await montar("Professor", [turma(7, "Jovens", "Aluno")]);

    expect(wrapper.find('[data-testid="painel-professor-stub"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="painel-gestao"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="painel-aluno-stub"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain("Turmas em que sou aluno(a)");
    expect(listarMinhasTurmas).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("o usuário comum recebe o Painel do aluno, sem os blocos dos outros painéis (Grupo 6c)", async () => {
    const { wrapper } = await montar("Usuario", [turma(7, "Jovens", "Aluno")]);

    expect(wrapper.find('[data-testid="painel-aluno-stub"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="painel-gestao"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="painel-professor-stub"]').exists()).toBe(false);
    wrapper.unmount();
  });
});
