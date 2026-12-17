import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import PrimeVue from "primevue/config";
import { createMemoryHistory, createRouter } from "vue-router";

import PainelAluno from "./PainelAluno.vue";
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import type { HistoricoPresencaPessoaVM } from "../../aplicacao/modelos/dtos";
import {
  listarMinhasTurmas,
  obterMeusDados,
  obterMinhaFrequencia,
  type MinhaFrequenciaTurmaVM,
  type MinhaTurmaVM,
} from "../../aplicacao/servicos/meusDadosServico";
import { listarHistoricoPresencasDaPessoa } from "../../aplicacao/servicos/presencasPessoaServico";

// RF3 / CSU04 (Grupo 6c): Painel do aluno com as rotas que o aluno já usa (Meus Dados, Minhas
// Turmas, Minha frequência e histórico). Serviços simulados.
vi.mock("../../aplicacao/servicos/meusDadosServico", () => ({
  listarMinhasTurmas: vi.fn(),
  obterMeusDados: vi.fn(),
  obterMinhaFrequencia: vi.fn(),
}));
vi.mock("../../aplicacao/servicos/presencasPessoaServico", () => ({
  listarHistoricoPresencasDaPessoa: vi.fn(),
}));

type Registro = [number, string, "Presente" | "Ausente", string | null];

function turma(
  departamentoId: number,
  nome: string,
  extra: Partial<MinhaTurmaVM> = {},
): MinhaTurmaVM {
  return {
    departamentoId,
    nome,
    tipo: "EBD",
    ativo: true,
    vinculo: "Aluno",
    matriculado: true,
    responsavel: "Prof. Exemplo",
    ...extra,
  };
}

function frequencia(departamentoId: number, nome: string, registros: Registro[], pendentes: string[] = []) {
  const presentes = registros.filter((r) => r[2] === "Presente").length;
  const ausentes = registros.length - presentes;
  return {
    departamentoId,
    nomeDepartamento: nome,
    dataInicio: "2026-09-14T04:00:00Z",
    dataFim: "2026-12-14T03:59:59Z",
    totalAulas: registros.length,
    presentes,
    ausentesMarcados: ausentes,
    naoRegistrado: 0,
    percentualPresenca: registros.length ? Math.round((presentes / registros.length) * 10000) / 100 : 0,
    aulas: registros
      .map(([aulaId, data, situacao, tema]) => ({ aulaId, data: `${data}T12:00:00Z`, situacao, tema }))
      .sort((a, b) => b.data.localeCompare(a.data)),
    aulasPendentes: pendentes.map((data, i) => ({
      id: 900 + i,
      data: `${data}T12:00:00Z`,
      materia: "Gênesis",
      professor: "Prof. Que Não Fechou",
      departamentoId,
      departamento: nome,
    })),
  } satisfies MinhaFrequenciaTurmaVM;
}

// Jovens: 2 de 3, presente nas duas últimas, falta em 01/11 com observação. Adultos: uma
// presença e uma aula mais nova ainda aberta. Crianças: matrícula sem aula ainda.
let frequencias: Record<number, MinhaFrequenciaTurmaVM> = {};
let historico: HistoricoPresencaPessoaVM[] = [];

function dadosPadrao() {
  frequencias = {
    7: frequencia(7, "Jovens", [
      [1, "2026-11-01", "Ausente", "Noé e a aliança"],
      [2, "2026-11-29", "Presente", "Babel"],
      [3, "2026-12-06", "Presente", "A criação"],
    ]),
    8: frequencia(8, "Adultos", [[10, "2026-11-29", "Presente", "Rute"]], ["2026-12-06"]),
    5: frequencia(5, "Crianças", []),
  };
  historico = [
    { aulaId: 1, observacao: "viagem com a família" },
    { aulaId: 2, observacao: null },
  ] as HistoricoPresencaPessoaVM[];
}

async function montar(pessoaId: number | null = 1) {
  const pinia = createPinia();
  setActivePinia(pinia);
  usarAutenticacaoStore().entrar({
    ExpiraEm: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    UsuarioId: 1,
    EmailUsuario: "maria@teste.com",
    Perfil: "Usuario",
    IgrejaId: 1,
    PessoaId: pessoaId,
  } as never);

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:pathMatch(.*)*", component: { template: "<div />" } }],
  });
  await router.push("/");
  await router.isReady();

  const wrapper = mount(PainelAluno, {
    attachTo: document.body,
    global: { plugins: [pinia, router, PrimeVue] },
  });
  await flushPromises();
  return { wrapper, router };
}

function cartao(wrapper: ReturnType<typeof mount>, nome: string) {
  return wrapper.findAll('[data-testid="painel-aluno-turma"]').find((c) => c.text().includes(nome))!;
}

describe("PainelAluno — última aula, turmas e aulas perdidas (Grupo 6c)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    dadosPadrao();
    vi.mocked(listarMinhasTurmas).mockReset().mockResolvedValue([
      turma(8, "Adultos", { responsavel: "Ana Luiza Costa" }),
      turma(7, "Jovens"),
      turma(5, "Crianças", { responsavel: null }),
      turma(9, "Antiga", { ativo: false }),
      turma(6, "Equipe", { vinculo: "Professor", matriculado: false }),
    ]);
    vi.mocked(obterMeusDados).mockReset().mockResolvedValue({ nome: "Maria Souza Lima" } as never);
    vi.mocked(obterMinhaFrequencia).mockReset().mockImplementation(async (id: number) => frequencias[id]!);
    vi.mocked(listarHistoricoPresencasDaPessoa).mockReset().mockImplementation(async () => historico);
  });

  it("consulta a Minha frequência só das turmas ativas com matrícula, sem período próprio", async () => {
    const { wrapper } = await montar();

    expect(obterMinhaFrequencia).toHaveBeenCalledTimes(3);
    for (const id of [5, 7, 8]) expect(obterMinhaFrequencia).toHaveBeenCalledWith(id);
    expect(listarHistoricoPresencasDaPessoa).toHaveBeenCalledWith(1);
    expect(wrapper.text()).not.toContain("Antiga");
    expect(wrapper.text()).not.toContain("Equipe");
    wrapper.unmount();
  });

  it("saudação pelo primeiro nome e, se Meus Dados falhar, o painel aparece sem ela", async () => {
    const { wrapper } = await montar();
    expect(wrapper.text()).toContain("Olá, Maria. Esta é a sua frequência na EBD.");
    wrapper.unmount();

    vi.mocked(obterMeusDados).mockRejectedValue(new Error("Network Error"));
    const semNome = await montar();
    expect(semNome.wrapper.text()).toContain("Sua frequência na EBD");
    expect(semNome.wrapper.find('[data-testid="painel-aluno"]').exists()).toBe(true);
    semNome.wrapper.unmount();
  });

  it("sua última aula: presença e tema, ou a chamada ainda não fechada sem o nome do professor", async () => {
    const { wrapper } = await montar();

    const itens = wrapper.findAll('[data-testid="painel-aluno-ultima-aula-item"]');
    // Crianças não teve aula: não aparece.
    expect(itens).toHaveLength(2);
    expect(itens[0]!.text().replace(/\s+/g, " ")).toBe(
      "A chamada de 06/12/2026, turma Adultos, ainda não foi fechada. Sua presença aparece aqui quando for.",
    );
    expect(itens[1]!.text().replace(/\s+/g, " ")).toContain("06/12/2026, turma Jovens: você esteve presente.");
    expect(itens[1]!.text()).toContain("Tema da aula: A criação");
    expect(wrapper.text()).not.toContain("Que Não Fechou");
    wrapper.unmount();
  });

  it("ausente na última aula: diz que não esteve presente", async () => {
    frequencias[7] = frequencia(7, "Jovens", [[3, "2026-12-06", "Ausente", null]]);
    const { wrapper } = await montar();

    const item = wrapper.findAll('[data-testid="painel-aluno-ultima-aula-item"]')[1]!;
    expect(item.text().replace(/\s+/g, " ")).toBe("06/12/2026, turma Jovens: você não esteve presente.");
    wrapper.unmount();
  });

  it("duas aulas no mesmo dia: a última aula diz quantas houve, e a perdida diz que foi uma delas", async () => {
    frequencias[7] = frequencia(7, "Jovens", [
      [2, "2026-12-09", "Ausente", "Primeira"],
      [3, "2026-12-09", "Presente", "Segunda"],
    ]);
    const { wrapper } = await montar();

    const item = wrapper.findAll('[data-testid="painel-aluno-ultima-aula-item"]')[1]!;
    expect(item.text().replace(/\s+/g, " ")).toBe(
      "09/12/2026, turma Jovens: houve 2 aulas. Você esteve presente em 1.",
    );
    // Com duas aulas no dia, o tema de uma só não aparece na última aula.
    expect(item.text()).not.toContain("Tema");
    const perdida = wrapper.get('[data-testid="painel-aluno-aula-perdida"]');
    expect(perdida.text()).toContain("09/12/2026");
    expect(perdida.get(".painel-aluno-turma-nome").text().replace(/\s+/g, " ")).toBe("Jovens · uma das 2 aulas do dia");
    expect(perdida.text()).toContain("Tema da aula: Primeira");
    wrapper.unmount();
  });

  it("duas aulas no mesmo dia, presente nas duas ou em nenhuma", async () => {
    frequencias[7] = frequencia(7, "Jovens", [
      [2, "2026-12-09", "Presente", null],
      [3, "2026-12-09", "Presente", null],
    ]);
    frequencias[8] = frequencia(8, "Adultos", [
      [10, "2026-12-06", "Ausente", null],
      [11, "2026-12-06", "Ausente", null],
    ]);
    const { wrapper } = await montar();

    const textos = wrapper.findAll('[data-testid="painel-aluno-ultima-aula-item"]').map((i) => i.text().replace(/\s+/g, " "));
    expect(textos).toContain("06/12/2026, turma Adultos: houve 2 aulas. Você não esteve presente em nenhuma.");
    expect(textos).toContain("09/12/2026, turma Jovens: houve 2 aulas. Você esteve presente nas 2.");
    wrapper.unmount();
  });

  it("vários professores na turma: 'Professores: A e B'", async () => {
    vi.mocked(listarMinhasTurmas).mockResolvedValue([turma(7, "Jovens", { responsavel: "Paula Regina Lima, Daniel" })]);
    const { wrapper } = await montar();

    expect(cartao(wrapper, "Jovens").text()).toContain("Professores: Paula Regina Lima e Daniel");
    wrapper.unmount();
  });

  it("cartão da turma: professor, 'Você veio a' com a frequência do RF6, trilha e sequência", async () => {
    const { wrapper } = await montar();

    const jovens = cartao(wrapper, "Jovens");
    expect(jovens.text()).toContain("Professor(a): Prof. Exemplo");
    expect(jovens.get('[data-testid="painel-aluno-percentual"]').text()).toBe("66,67%");
    expect(jovens.get('[data-testid="painel-aluno-frequencia"]').text()).toBe("Você veio a 2 de 3 aulas");
    expect(jovens.get('[data-testid="painel-aluno-trilha-rotulo"]').text()).toBe("Suas últimas 3 aulas, de 01/11 a 06/12:");
    const trilha = jovens.findAll('[data-testid="painel-aluno-trilha"] li');
    expect(trilha.map((t) => t.attributes("aria-label"))).toEqual([
      "01/11/2026: ausente",
      "29/11/2026: presente",
      "06/12/2026: presente",
    ]);
    expect(jovens.get('[data-testid="painel-aluno-sequencia"]').text()).toBe("Você veio às últimas 2 aulas seguidas.");

    // Uma aula só: singular e sem sequência.
    const adultos = cartao(wrapper, "Adultos");
    expect(adultos.text()).toContain("Professor(a): Ana Luiza Costa");
    expect(adultos.get('[data-testid="painel-aluno-percentual"]').text()).toBe("100%");
    expect(adultos.get('[data-testid="painel-aluno-frequencia"]').text()).toBe("Você veio a 1 de 1 aula");
    expect(adultos.get('[data-testid="painel-aluno-trilha-rotulo"]').text()).toBe("Sua aula de 29/11:");
    expect(adultos.find('[data-testid="painel-aluno-sequencia"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("turma sem aula com a chamada fechada: traço, sem trilha e sem professor quando não há", async () => {
    const { wrapper } = await montar();

    const criancas = cartao(wrapper, "Crianças");
    expect(criancas.get('[data-testid="painel-aluno-percentual"]').text()).toBe("—");
    // R2-LG6: o traço vem com o rótulo "Frequência:".
    expect(criancas.get('[data-testid="painel-aluno-percentual-rotulo"]').text()).toBe("Frequência:");
    expect(criancas.get('[data-testid="painel-aluno-frequencia"]').text()).toBe(
      "Ainda não há aulas suas com a chamada fechada nos últimos 90 dias.",
    );
    expect(criancas.find('[data-testid="painel-aluno-trilha"]').exists()).toBe(false);
    expect(criancas.text()).not.toContain("Professor(a)");
    wrapper.unmount();
  });

  it("só os próprios registros: sem classificação do Acompanhamento nem comparação (RNF 3.7)", async () => {
    const { wrapper } = await montar();

    const texto = wrapper.text().toLowerCase();
    for (const proibido of ["crítico", "atenção", "média", "turma toda", "consolidada"]) {
      expect(texto).not.toContain(proibido);
    }
    wrapper.unmount();
  });

  it("Minha frequência abre a tela da turma", async () => {
    const { wrapper, router } = await montar();

    await cartao(wrapper, "Jovens").get('[data-testid="painel-aluno-turma-acao"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/departamentos/7/minha-frequencia");
    wrapper.unmount();
  });

  it("aulas perdidas: data, turma, tema e observação, da mais recente para a mais antiga", async () => {
    frequencias[8] = frequencia(8, "Adultos", [[10, "2026-11-22", "Ausente", null]]);
    const { wrapper } = await montar();

    const itens = wrapper.findAll('[data-testid="painel-aluno-aula-perdida"]');
    expect(itens).toHaveLength(2);
    expect(itens[0]!.text()).toContain("22/11/2026");
    expect(itens[0]!.text()).toContain("Adultos");
    // Sem tema, a linha não aparece.
    expect(itens[0]!.text()).not.toContain("Tema");
    expect(itens[1]!.text()).toContain("01/11/2026");
    expect(itens[1]!.text()).toContain("Tema da aula: Noé e a aliança");
    expect(itens[1]!.text()).toContain("Observação do(a) professor(a): viagem com a família");
    expect(itens[1]!.text()).not.toContain("aulas do dia");
    wrapper.unmount();
  });

  it("aulas perdidas: cinco por vez, com 'Mostrar mais (1 restante)' no singular", async () => {
    frequencias[7] = frequencia(
      7,
      "Jovens",
      Array.from({ length: 6 }, (_, i): Registro => [100 + i, `2026-10-${String(i + 10)}`, "Ausente", null]),
    );
    const { wrapper } = await montar();

    expect(wrapper.findAll('[data-testid="painel-aluno-aula-perdida"]')).toHaveLength(5);
    const botao = wrapper.findAll("button").find((b) => b.text().startsWith("Mostrar mais"))!;
    expect(botao.text()).toBe("Mostrar mais (1 restante)");
    await botao.trigger("click");
    expect(wrapper.findAll('[data-testid="painel-aluno-aula-perdida"]')).toHaveLength(6);
    wrapper.unmount();
  });

  it("sem falta, a mensagem; sem nenhuma aula com registro, o bloco não aparece", async () => {
    frequencias[7] = frequencia(7, "Jovens", [[2, "2026-11-29", "Presente", null]]);
    const { wrapper } = await montar();
    expect(wrapper.get('[data-testid="painel-aluno-perdidas"]').text()).toContain(
      "Você não faltou nenhuma aula nos últimos 90 dias.",
    );
    wrapper.unmount();

    frequencias = { 5: frequencia(5, "Crianças", []) };
    vi.mocked(listarMinhasTurmas).mockResolvedValue([turma(5, "Crianças")]);
    const semAula = await montar();
    expect(semAula.wrapper.find('[data-testid="painel-aluno-perdidas"]').exists()).toBe(false);
    expect(semAula.wrapper.find('[data-testid="painel-aluno-ultima-aula"]').exists()).toBe(false);
    semAula.wrapper.unmount();
  });

  it("colunas: última aula e turmas na principal, aulas perdidas na lateral, rodapé fora das duas", async () => {
    const { wrapper } = await montar();

    const colunas = wrapper.get('[data-testid="painel-aluno-colunas"]');
    expect(colunas.classes()).toContain("painel-aluno-com-lateral");
    const principal = colunas.get('[data-testid="painel-aluno-coluna-principal"]');
    const lateral = colunas.get('[data-testid="painel-aluno-coluna-lateral"]');
    expect(principal.findAll("section").map((s) => s.attributes("data-testid"))).toEqual([
      "painel-aluno-ultima-aula",
      "painel-aluno-turmas",
    ]);
    expect(lateral.findAll("section").map((s) => s.attributes("data-testid"))).toEqual(["painel-aluno-perdidas"]);
    expect(colunas.find('[data-testid="painel-aluno-ajuda"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="painel-aluno-ajuda"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it("sem aula com registro, não há coluna lateral e a principal fica sozinha", async () => {
    frequencias = { 5: frequencia(5, "Crianças", []) };
    vi.mocked(listarMinhasTurmas).mockResolvedValue([turma(5, "Crianças")]);
    const { wrapper } = await montar();

    const colunas = wrapper.get('[data-testid="painel-aluno-colunas"]');
    expect(colunas.classes()).not.toContain("painel-aluno-com-lateral");
    expect(colunas.find('[data-testid="painel-aluno-coluna-lateral"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("rodapé de ajuda e legenda com a linguagem do aluno", async () => {
    const { wrapper } = await montar();

    expect(wrapper.get('[data-testid="painel-aluno-ajuda"]').text()).toBe(
      "Algo errado na sua presença? Fale com o(a) professor(a) da turma.",
    );
    expect(wrapper.get('[data-testid="painel-aluno-legenda"]').text().replace(/\s+/g, " ")).toBe(
      "Só contam as aulas dos últimos 90 dias em que o(a) professor(a) já fechou a chamada.",
    );
    expect(wrapper.get('[data-testid="painel-aluno-turmas"] .card-tabela-titulo').text()).toBe(
      "Minhas turmas (últimos 90 dias)",
    );
    wrapper.unmount();
  });

  it("sem matrícula ativa em turma ativa, o texto de sempre e nenhuma Minha frequência consultada", async () => {
    vi.mocked(listarMinhasTurmas).mockResolvedValue([turma(9, "Antiga", { ativo: false })]);
    const { wrapper } = await montar();

    expect(wrapper.get('[data-testid="painel-aluno-sem-turmas"]').text()).toBe(
      "Você ainda não está matriculado(a) em nenhuma turma. Procure a secretaria/administração da igreja.",
    );
    expect(obterMinhaFrequencia).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="painel-aluno-ajuda"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("FE1: falha na carga mostra a mensagem com Recarregar e nenhum número", async () => {
    vi.mocked(obterMinhaFrequencia).mockRejectedValue(new Error("Network Error"));
    const { wrapper } = await montar();

    expect(wrapper.text()).toContain("Não foi possível carregar o painel. Use Recarregar.");
    expect(wrapper.text()).not.toContain("Network Error");
    expect(wrapper.find('[data-testid="painel-aluno"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("FE2: conta sem pessoa vinculada recebe a orientação e nada é consultado", async () => {
    const { wrapper } = await montar(null);

    expect(wrapper.text()).toContain("Seu usuário não está vinculado a uma pessoa. Procure o administrador.");
    expect(listarMinhasTurmas).not.toHaveBeenCalled();
    expect(obterMinhaFrequencia).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("numa recarga sobre outra, a resposta antiga é descartada", async () => {
    const { wrapper } = await montar();
    let liberar!: () => void;
    vi.mocked(listarMinhasTurmas).mockImplementationOnce(
      () => new Promise((r) => (liberar = () => r([turma(5, "Crianças")]))),
    );

    const vm = wrapper.vm as unknown as { carregar: () => Promise<void> };
    const antiga = vm.carregar();
    const nova = vm.carregar();
    await nova;
    liberar();
    await antiga;
    await flushPromises();

    expect(wrapper.findAll('[data-testid="painel-aluno-turma"]')).toHaveLength(3);
    wrapper.unmount();
  });
});
