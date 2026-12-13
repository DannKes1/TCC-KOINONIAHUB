import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import PrimeVue from "primevue/config";
import Tooltip from "primevue/tooltip";
import { ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaPainel from "./PaginaPainel.vue";
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import { listarAulasPorDepartamento } from "../../aplicacao/servicos/aulasServico";
import { listarMinhasTurmas, type MinhaTurmaVM } from "../../aplicacao/servicos/meusDadosServico";
import type { AulaVM } from "../../aplicacao/modelos/dtos";

// Ajuste C2 (RF3: o Painel segue o perfil): no Painel do Professor, a conta que também é
// aluno(a) vê no fim "Turmas em que sou aluno(a)", com "Minha frequência", só para as turmas
// ativas. Desde o Grupo 6a, o Painel da gestão é o componente PainelGestao (rota própria,
// spec próprio); aqui só se confere que o perfil de gestão o recebe. Serviços simulados.
const compacta = ref(true);
vi.mock("../../aplicacao/composables/usarTelaCompacta", () => ({
  usarTelaCompacta: () => compacta,
}));

vi.mock("../../aplicacao/servicos/departamentosServico", () => ({
  listarDepartamentos: vi.fn(async () => [
    { id: 7, nome: "Jovens", tipo: "EBD", ativo: true },
    { id: 8, nome: "Adultos", tipo: "EBD", ativo: true },
  ]),
}));

vi.mock("../../aplicacao/servicos/pessoasServico", () => ({
  listarPessoas: vi.fn(async () => []),
}));

vi.mock("../../aplicacao/servicos/presencasPessoaServico", () => ({
  listarHistoricoPresencasDaPessoa: vi.fn(async () => []),
}));

vi.mock("../../aplicacao/servicos/aulasServico", () => ({
  listarAulasPorDepartamento: vi.fn(),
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

function aula(id: number, departamentoId: number, situacao: AulaVM["situacao"]): AulaVM {
  return {
    id,
    data: `2026-11-0${(id % 9) + 1}T12:00:00Z`,
    tema: "Tema",
    conteudo: null,
    situacao,
    pendenteFechamento: false,
    possuiPresencas: false,
    quantidadeVisitantes: 0,
    materiaId: departamentoId,
    nomeMateria: `Matéria ${departamentoId}`,
    departamentoId,
    nomeDepartamento: departamentoId === 7 ? "Jovens" : "Adultos",
    professorId: 3,
    nomeProfessor: "Professor",
    criadoEm: "2026-11-01T12:00:00Z",
  };
}

// Turma 7 (Jovens): uma aula Em aberto (21) e uma Consolidada (22). Turma 8 (Adultos):
// uma aula Em aberto (31).
const aulasPorTurma: Record<number, AulaVM[]> = {
  7: [aula(21, 7, "EmAberto"), aula(22, 7, "Consolidada")],
  8: [aula(31, 8, "EmAberto")],
};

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
    global: { plugins: [pinia, router, PrimeVue], directives: { tooltip: Tooltip } },
  });
  await flushPromises();
  return { wrapper, router };
}

describe("PaginaPainel — painel por perfil e bloco da própria conta (ajuste C2)", () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = "";
    compacta.value = true;
    vi.mocked(listarAulasPorDepartamento).mockImplementation(async (id: number) => aulasPorTurma[id] ?? []);
  });

  it("o perfil de gestão recebe o Painel da gestão, sem Turmas em que sou aluno(a) (Grupo 6a)", async () => {
    const { wrapper } = await montar("Admin", [turma(7, "Jovens", "Aluno")]);

    expect(wrapper.find('[data-testid="painel-gestao"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="painel-turmas-como-aluno"]').exists()).toBe(false);
    expect(listarMinhasTurmas).not.toHaveBeenCalled();
    expect(listarAulasPorDepartamento).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("Professor matriculado(a) vê no fim, no desktop, só as turmas ativas de aluno(a), e não vê o bloco da gestão", async () => {
    compacta.value = false;
    const { wrapper, router } = await montar("Professor", [
      turma(8, "Adultos", "Professor"),
      turma(7, "Jovens", "Aluno"),
      turma(9, "Turma antiga", "Aluno", false),
    ]);

    const bloco = wrapper.get('[data-testid="painel-turmas-como-aluno"]');
    const cartoesDoPainel = wrapper.findAll(".card-tabela");
    expect(cartoesDoPainel[cartoesDoPainel.length - 1]!.element).toBe(bloco.element);
    expect(wrapper.find('[data-testid="painel-gestao"]').exists()).toBe(false);

    const linhas = bloco.findAll("tbody tr");
    expect(linhas).toHaveLength(1);
    expect(linhas[0]!.text()).toContain("Jovens");
    expect(bloco.text()).not.toContain("Adultos");
    expect(bloco.text()).not.toContain("Turma antiga");

    await bloco.get('[data-testid="painel-minha-frequencia"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/departamentos/7/minha-frequencia");
    wrapper.unmount();
  });

  it("Professor que também é aluno(a) da própria turma vê a turma em Turmas em que sou aluno(a) (RF6)", async () => {
    compacta.value = false;
    const { wrapper, router } = await montar("Professor", [
      turma(8, "Adultos", "Professor", true, true),
      turma(10, "Casais", "Professor"),
    ]);

    const bloco = wrapper.get('[data-testid="painel-turmas-como-aluno"]');
    const linhas = bloco.findAll("tbody tr");
    expect(linhas).toHaveLength(1);
    expect(linhas[0]!.text()).toContain("Adultos");

    await bloco.get('[data-testid="painel-minha-frequencia"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/departamentos/8/minha-frequencia");
    wrapper.unmount();
  });

  it("sem matrícula em turma ativa, o bloco não aparece no Painel do Professor (só atribuição ou só turma inativa)", async () => {
    const professor = await montar("Professor", [turma(8, "Adultos", "Professor")]);
    expect(professor.wrapper.find('[data-testid="painel-turmas-como-aluno"]').exists()).toBe(false);
    professor.wrapper.unmount();

    const soInativa = await montar("Professor", [turma(9, "Turma antiga", "Aluno", false)]);
    expect(soInativa.wrapper.find('[data-testid="painel-turmas-como-aluno"]').exists()).toBe(false);
    soInativa.wrapper.unmount();
  });

  it("o Painel do usuário não ganha os blocos dos outros painéis (RF3: os painéis não se misturam)", async () => {
    const { wrapper } = await montar("Usuario", [turma(7, "Jovens", "Aluno")]);

    expect(wrapper.find('[data-testid="painel-turmas-como-aluno"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="painel-gestao"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="painel-aluno-turmas-cartoes"]').text()).toContain("Jovens");
    wrapper.unmount();
  });

  it("a nota do histórico do usuário diz o que ele soma: todas as turmas e matrículas", async () => {
    const { wrapper } = await montar("Usuario", [turma(7, "Jovens", "Aluno")]);

    const nota = wrapper.get(".card-tabela-nota").text();
    expect(nota).toContain("todas as turmas e matrículas, inclusive as de turmas de que você já saiu");
    expect(nota).toContain("a Minha frequência de cada turma considera só a matrícula atual");
    expect(nota).not.toContain("mesma regra");
    wrapper.unmount();
  });

  it("depois de um Recarregar, a resposta antiga das turmas da conta é descartada", async () => {
    const { wrapper } = await montar("Professor", []);
    const recarregar = () =>
      wrapper.findAll("button").find((b) => b.text().includes("Recarregar"))!.trigger("click");

    // Primeiro Recarregar: a resposta das turmas da conta demora.
    let responderAntiga!: (turmas: MinhaTurmaVM[]) => void;
    vi.mocked(listarMinhasTurmas).mockImplementationOnce(
      () => new Promise((resolve) => (responderAntiga = resolve)),
    );
    await recarregar();
    await flushPromises();

    // Segundo Recarregar: responde logo, sem turmas. Depois chega a resposta antiga.
    await recarregar();
    await flushPromises();
    responderAntiga([turma(7, "Jovens", "Aluno")]);
    await flushPromises();

    expect(wrapper.find('[data-testid="painel-turmas-como-aluno"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("se a carga das turmas da conta falha, o resto do Painel do Professor aparece, sem erro e sem o bloco", async () => {
    const { wrapper } = await montar("Professor", new Error("falha de rede"));

    expect(wrapper.text()).toContain("Aulas em aberto");
    expect(wrapper.text()).toContain("Jovens");
    expect(wrapper.text()).not.toContain("Não foi possível carregar o painel.");
    expect(wrapper.find('[data-testid="painel-turmas-como-aluno"]').exists()).toBe(false);
    wrapper.unmount();
  });
});
