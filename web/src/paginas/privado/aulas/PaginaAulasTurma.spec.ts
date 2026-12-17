import { flushPromises, mount } from "@vue/test-utils";
import Calendar from "primevue/calendar";
import PrimeVue from "primevue/config";
import Dropdown from "primevue/dropdown";
import Tooltip from "primevue/tooltip";
import { ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaAulasTurma from "./PaginaAulasTurma.vue";
import { listarMaterias } from "../../../aplicacao/servicos/materiasServico";
import MenuAcoes from "../../../components/ui/MenuAcoes.vue";
import type { OpcoesConfirmacao } from "../../../aplicacao/servicos/notificacoes";
import {
  atualizarAula,
  criarAula,
  excluirAula,
  listarAulasPorDepartamento,
} from "../../../aplicacao/servicos/aulasServico";

// Etapa 6.5 (RF45 / CSU09 FA1–FA3): no ⋮ da aba Aulas, "Editar aula" só em aula
// Em aberto e "Excluir aula" só em aula Em aberto sem registro de presença; o
// diálogo de nova aula serve à edição e a exclusão passa pela confirmação comum.
// Ajuste A4: na aula Consolidada o botão principal é "Ver presenças" e abre
// as presenças (CSU09 FA4); o item de mesmo nome sai do ⋮. Os casos do A4 alternam entre
// cartões (padrão) e a tabela do desktop.
const compacta = ref(true);
vi.mock("../../../aplicacao/composables/usarTelaCompacta", () => ({
  usarTelaCompacta: () => compacta,
}));

const requireConfirmacao = vi.fn<(opcoes: OpcoesConfirmacao) => void>();
vi.mock("primevue/useconfirm", () => ({
  useConfirm: () => ({ require: requireConfirmacao, close: vi.fn() }),
}));

const sessao = vi.hoisted(() => ({ isAdmin: false }));
vi.mock("../../../aplicacao/armazenamentos/autenticacaoStore", () => ({
  usarAutenticacaoStore: () => sessao,
}));

vi.mock("../../../aplicacao/servicos/departamentosServico", () => ({
  obterDepartamento: vi.fn(async (id: number) => ({ id, nome: "Jovens", tipo: "EBD", ativo: true })),
}));

vi.mock("../../../aplicacao/servicos/materiasServico", () => ({
  listarMaterias: vi.fn(async () => [
    { id: 1, nome: "Samuel", ativo: true, ordemExibicao: 1, departamentoId: 7, nomeDepartamento: "Jovens", criadoEm: "", atualizadoEm: null },
    { id: 2, nome: "Reis", ativo: true, ordemExibicao: 2, departamentoId: 7, nomeDepartamento: "Jovens", criadoEm: "", atualizadoEm: null },
    { id: 3, nome: "Juízes", ativo: false, ordemExibicao: 3, departamentoId: 7, nomeDepartamento: "Jovens", criadoEm: "", atualizadoEm: null },
  ]),
}));

vi.mock("../../../aplicacao/servicos/atribuicoesServico", () => ({
  listarAtribuicoesPorDepartamento: vi.fn(async () => [
    { id: 1, pessoaId: 10, pessoaNome: "Paula", funcao: "Professor", ativo: true, departamentoId: 7 },
  ]),
}));

function aula(id: number, extra: Record<string, unknown>) {
  return {
    id,
    data: `2026-10-${String(id).padStart(2, "0")}T12:00:00Z`,
    tema: `Aula ${id}`,
    conteudo: null,
    situacao: "EmAberto",
    pendenteFechamento: false,
    possuiPresencas: false,
    quantidadeVisitantes: 0,
    materiaId: 1,
    nomeMateria: "Samuel",
    departamentoId: 7,
    nomeDepartamento: "Jovens",
    professorId: 10,
    nomeProfessor: "Paula",
    criadoEm: "",
    ...extra,
  };
}

vi.mock("../../../aplicacao/servicos/aulasServico", () => ({
  listarAulasPorDepartamento: vi.fn(async () => [
    // Em aberto sem presenças, Em aberto com presenças e Consolidada.
    aula(18, { tema: "Sem presencas", conteudo: "Conteudo da 18" }),
    aula(11, { tema: "Com presencas", possuiPresencas: true }),
    aula(4, { tema: "Fechada", situacao: "Consolidada", possuiPresencas: true }),
  ]),
  criarAula: vi.fn(async () => undefined),
  atualizarAula: vi.fn(async () => undefined),
  excluirAula: vi.fn(async () => undefined),
  consolidarAula: vi.fn(async () => undefined),
  marcarAulaNaoRealizada: vi.fn(async () => undefined),
  reabrirAula: vi.fn(async () => undefined),
  extrairAlunosSemRegistro: vi.fn(() => []),
}));

let roteadorAtual: ReturnType<typeof createRouter>;

async function montar(endereco = "/departamentos/7/aulas") {
  const recarregarResumo = vi.fn(async () => undefined);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/departamentos/:departamentoId/aulas", component: PaginaAulasTurma },
      { path: "/aulas/:aulaId/chamada", component: { template: "<div />" } },
      { path: "/aulas/:aulaId/presencas", component: { template: "<div />" } },
    ],
  });
  await router.push(endereco);
  roteadorAtual = router;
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
  return { wrapper, recarregarResumo, router };
}

// Rótulos que o ⋮ de um cartão oferece (o MenuAcoes já filtra `visible`).
function rotulosDoMenu(wrapper: ReturnType<typeof mount>, indice: number): string[] {
  const menu = wrapper.findAllComponents(MenuAcoes)[indice]!;
  return menu
    .props("itens")
    .filter((item) => (typeof item.visible === "function" ? item.visible() : item.visible !== false))
    .map((item) => String(item.label));
}

// Abre o ⋮ do primeiro cartão e aciona o item pelo rótulo, no menu popup.
async function acionarNoMenu(wrapper: ReturnType<typeof mount>, rotulo: string) {
  await wrapper.findAll('[data-testid="aula-cartao"]')[0]!.get('[data-testid="menu-acoes"]').trigger("click");
  await flushPromises();
  const item = Array.from(document.querySelectorAll<HTMLElement>(".p-menu-item-link, .p-menuitem-link"))
    .find((el) => el.textContent?.includes(rotulo));
  expect(item, `item "${rotulo}" no ⋮`).toBeDefined();
  item!.click();
  await flushPromises();
}

describe("PaginaAulasTurma — Editar e Excluir aula Em aberto (RF45, 6.5)", () => {
  let wrapperAtual: ReturnType<typeof mount> | null = null;

  // O Dropdown (Select) do PrimeVue consulta matchMedia e o Textarea com autoResize
  // usa ResizeObserver; o jsdom não implementa nenhum dos dois.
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
    Object.defineProperty(window, "ResizeObserver", {
      configurable: true,
      writable: true,
      value: class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    });
  });

  beforeEach(() => {
    requireConfirmacao.mockClear();
    vi.mocked(criarAula).mockClear();
    vi.mocked(atualizarAula).mockClear();
    vi.mocked(excluirAula).mockClear();
  });

  afterEach(() => {
    wrapperAtual?.unmount();
    wrapperAtual = null;
    document.body.innerHTML = "";
    compacta.value = true;
  });

  it("Aula Consolidada: o botão principal é 'Ver presenças', abre as presenças e o ⋮ não repete o item (CSU09 FA4)", async () => {
    const { wrapper, router } = await montar();
    wrapperAtual = wrapper;

    const botoes = wrapper.findAll('[data-testid="aula-chamada"]');
    expect(botoes[2]!.text()).toBe("Ver presenças");
    expect(rotulosDoMenu(wrapper, 2)).not.toContain("Ver presenças registradas");

    await botoes[2]!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/aulas/4/presencas");
  });

  // Decisão do autor de 16/12/2026: "Ver presenças registradas" só na Em aberto. A Não
  // realizada nunca tem presenças (garantido pela API), e "Ver chamada" já mostra isso.
  it("'Fazer chamada' e 'Ver chamada' abrem a chamada; só a Em aberto tem 'Ver presenças registradas', e a Não realizada fica sem ações a mais", async () => {
    vi.mocked(listarAulasPorDepartamento).mockResolvedValueOnce([
      aula(18, { tema: "Aberta" }),
      aula(9, { tema: "Sem aula", situacao: "NaoRealizada" }),
    ] as never);
    const { wrapper, router } = await montar();
    wrapperAtual = wrapper;

    const botoes = wrapper.findAll('[data-testid="aula-chamada"]');
    expect(botoes.map((b) => b.text())).toEqual(["Fazer chamada", "Ver chamada"]);
    expect(rotulosDoMenu(wrapper, 0)).toContain("Ver presenças registradas");
    expect(rotulosDoMenu(wrapper, 1)).toEqual([]);
    const naoRealizada = wrapper.findAll('[data-testid="aula-cartao"]')[1]!;
    expect(naoRealizada.find('[data-testid="menu-acoes"]').exists()).toBe(false);
    expect(naoRealizada.find('[data-testid="menu-acao-unica"]').exists()).toBe(false);

    await botoes[1]!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/aulas/9/chamada");
  });

  // Decisão do autor de 16/12/2026: "Reabrir aula" é a única ação que fica no ⋮ mesmo sozinha.
  it("Admin: na Consolidada e na Não realizada, o ⋮ fica só com 'Reabrir aula', sem botão direto", async () => {
    sessao.isAdmin = true;
    try {
      vi.mocked(listarAulasPorDepartamento).mockResolvedValueOnce([
        aula(9, { tema: "Sem aula", situacao: "NaoRealizada" }),
        aula(4, { tema: "Fechada", situacao: "Consolidada" }),
      ] as never);
      const { wrapper } = await montar();
      wrapperAtual = wrapper;

      for (const cartao of wrapper.findAll('[data-testid="aula-cartao"]')) {
        expect(cartao.find('[data-testid="aula-reabrir"]').exists()).toBe(false);
        expect(cartao.find('[data-testid="menu-acoes"]').exists()).toBe(true);
      }
      expect(rotulosDoMenu(wrapper, 0)).toEqual(["Reabrir aula"]);
      expect(rotulosDoMenu(wrapper, 1)).toEqual(["Reabrir aula"]);
    } finally {
      sessao.isAdmin = false;
    }
  });

  it("Desktop: na linha da aula Consolidada, 'Ver presenças' abre as presenças", async () => {
    compacta.value = false;
    const { wrapper, router } = await montar();
    wrapperAtual = wrapper;

    expect(wrapper.find(".p-datatable").exists()).toBe(true);
    const botao = wrapper
      .findAll('.p-datatable [data-testid="aula-chamada"]')
      .filter((b) => b.text() === "Ver presenças");
    expect(botao).toHaveLength(1);

    await botao[0]!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/aulas/4/presencas");
  });

  it("Editar só em aula Em aberto; Excluir e Não realizada só em Em aberto sem presenças (CSU09 FA3, CSU11 FA2)", async () => {
    const { wrapper } = await montar();
    wrapperAtual = wrapper;

    // Cartões da mais recente para a mais antiga: 18 (sem presenças), 11 (com), 4 (Consolidada).
    expect(wrapper.findAll('[data-testid="aula-cartao"]')).toHaveLength(3);
    expect(wrapper.find(".p-datatable").exists()).toBe(false);

    const semPresencas = rotulosDoMenu(wrapper, 0);
    expect(semPresencas).toContain("Editar aula");
    expect(semPresencas).toContain("Excluir aula");
    expect(semPresencas).toContain("Marcar como Não realizada");

    // Com presenças: a API recusaria (RNF 33.7), então o ⋮ não oferece (CSU11 FA2).
    const comPresencas = rotulosDoMenu(wrapper, 1);
    expect(comPresencas).toContain("Editar aula");
    expect(comPresencas).not.toContain("Excluir aula");
    expect(comPresencas).not.toContain("Marcar como Não realizada");

    const consolidada = rotulosDoMenu(wrapper, 2);
    expect(consolidada).not.toContain("Editar aula");
    expect(consolidada).not.toContain("Excluir aula");
    expect(consolidada).not.toContain("Marcar como Não realizada");
  });

  // Decisão do autor de 14/12/2026: "Excluir aula" em vermelho no ⋮, como as outras ações
  // destrutivas. As demais ações da aula continuam na cor comum.
  it("no ⋮, só 'Excluir aula' fica em vermelho, e por último", async () => {
    const { wrapper } = await montar();
    wrapperAtual = wrapper;

    await wrapper.findAll('[data-testid="aula-cartao"]')[0]!.get('[data-testid="menu-acoes"]').trigger("click");
    await flushPromises();
    const itens = Array.from(document.querySelectorAll<HTMLElement>(".p-menu-item"));
    const emVermelho = itens.filter((el) => el.classList.contains("menu-item-perigo"));
    expect(emVermelho.map((el) => el.textContent?.trim())).toEqual(["Excluir aula"]);
    expect(itens[itens.length - 1]!.textContent?.trim()).toBe("Excluir aula");
  });

  it("Editar abre o diálogo preenchido e Salvar chama atualizarAula e reconta o cabeçalho (FA1)", async () => {
    const { wrapper, recarregarResumo } = await montar();
    wrapperAtual = wrapper;

    await acionarNoMenu(wrapper, "Editar aula");

    const dialogo = document.querySelector<HTMLElement>('[data-testid="aula-dialogo"]');
    expect(dialogo).not.toBeNull();
    expect(dialogo!.textContent).toContain("Editar aula");

    const campoTema = dialogo!.querySelector<HTMLInputElement>("input.p-inputtext:not(.p-datepicker-input)");
    expect(campoTema!.value).toBe("Sem presencas");
    const campoConteudo = dialogo!.querySelector<HTMLTextAreaElement>('[data-testid="aula-conteudo"]');
    expect(campoConteudo!.value).toBe("Conteudo da 18");

    campoTema!.value = "Tema editado";
    campoTema!.dispatchEvent(new Event("input"));
    campoConteudo!.value = "Conteudo editado";
    campoConteudo!.dispatchEvent(new Event("input"));
    await flushPromises();

    dialogo!.querySelector<HTMLButtonElement>('[data-testid="aula-salvar"]')!.click();
    await flushPromises();

    expect(criarAula).not.toHaveBeenCalled();
    expect(atualizarAula).toHaveBeenCalledTimes(1);
    expect(vi.mocked(atualizarAula).mock.calls[0]![0]).toBe(18);
    expect(vi.mocked(atualizarAula).mock.calls[0]![1]).toMatchObject({
      Tema: "Tema editado",
      Conteudo: "Conteudo editado",
      MateriaId: 1,
      ProfessorId: 10,
    });
    expect(recarregarResumo).toHaveBeenCalledTimes(1);
  });

  it("Excluir pede a confirmação comum e, aceita, chama excluirAula e reconta o cabeçalho (FA2)", async () => {
    const { wrapper, recarregarResumo } = await montar();
    wrapperAtual = wrapper;

    await acionarNoMenu(wrapper, "Excluir aula");

    expect(excluirAula).not.toHaveBeenCalled();
    const opcoes = requireConfirmacao.mock.calls[requireConfirmacao.mock.calls.length - 1]![0];
    expect(opcoes.header).toBe("Excluir aula");
    expect(opcoes.acceptLabel).toBe("Excluir");
    expect((opcoes as Record<string, unknown>).acceptClass).toBeUndefined();

    await opcoes.accept!();
    await flushPromises();

    expect(excluirAula).toHaveBeenCalledWith(18);
    expect(recarregarResumo).toHaveBeenCalledTimes(1);
  });

  // SonarCloud Web:S6853: cada rótulo do diálogo aponta (for) para o campo que
  // descreve, e os Dropdowns de Matéria e Professor recebem o nome do rótulo por
  // aria-labelledby. No jsdom o PrimeVue não liga o clique do rótulo ao Dropdown
  // (offsetParent é sempre null), por isso o caso confere só os atributos.
  it("Nova aula: todo rótulo do diálogo aponta para um campo e os Dropdowns são nomeados pelo rótulo (S6853)", async () => {
    const { wrapper } = await montar();
    wrapperAtual = wrapper;

    await wrapper.get('[data-testid="aulas-nova"]').trigger("click");
    await flushPromises();

    const dialogo = document.querySelector<HTMLElement>('[data-testid="aula-dialogo"]');
    expect(dialogo).not.toBeNull();
    expect(dialogo!.textContent).toContain("Nova aula");

    const rotulos = Array.from(dialogo!.querySelectorAll("label"));
    expect(rotulos).toHaveLength(5);
    for (const rotulo of rotulos) {
      const alvo = rotulo.htmlFor;
      expect(alvo, `rótulo "${rotulo.textContent}" sem for`).not.toBe("");
      expect(document.querySelectorAll(`[id="${alvo}"]`), `id "${alvo}" único no documento`).toHaveLength(1);
      const campo = document.getElementById(alvo);
      expect(campo!.matches("input, textarea, [role='combobox']"), `#${alvo} é um campo`).toBe(true);
    }

    // Cada rótulo aponta para o seu campo, não só para algum campo.
    const alvoDe = (texto: string) =>
      document.getElementById(rotulos.find((r) => r.textContent!.trim() === texto)!.htmlFor);
    // Revisão de usabilidade (13/12/2026), decisão G: asterisco nos obrigatórios, com a legenda.
    expect(alvoDe("Data *")?.closest(".p-datepicker")).not.toBeNull();
    expect(alvoDe("Tema")?.getAttribute("data-testid")).toBe("aula-tema");
    expect(alvoDe("Conteúdo")?.getAttribute("data-testid")).toBe("aula-conteudo");

    for (const [testid, texto] of [
      ["aula-materia", "Matéria *"],
      ["aula-professor", "Professor *"],
    ] as const) {
      const combobox = dialogo!.querySelector<HTMLElement>(`[data-testid="${testid}"] [role="combobox"]`);
      expect(combobox, `combobox de ${texto}`).not.toBeNull();
      const idRotulo = combobox!.getAttribute("aria-labelledby");
      expect(idRotulo, `aria-labelledby de ${texto}`).toBeTruthy();
      const rotulo = document.getElementById(idRotulo!) as HTMLLabelElement | null;
      expect(rotulo?.tagName).toBe("LABEL");
      expect(rotulo!.textContent!.trim()).toBe(texto);
      expect(rotulo!.htmlFor).toBe(combobox!.id);
    }
  });

  // RF24 / RF32: matéria inativa não recebe aula nova; a aula antiga dela continua editável
  // com a própria matéria, marcada como inativa.
  function nomesDasMaterias(wrapper: ReturnType<typeof mount>) {
    const dropdown = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "aula-materia")!;
    return (dropdown.props("options") as { nome: string }[]).map((m) => m.nome);
  }

  it("Nova aula: o seletor lista só as matérias ativas", async () => {
    const { wrapper } = await montar();
    wrapperAtual = wrapper;

    await wrapper.get('[data-testid="aulas-nova"]').trigger("click");
    await flushPromises();

    expect(nomesDasMaterias(wrapper)).toEqual(["Samuel", "Reis"]);
  });

  it("Editar aula de matéria inativa: a matéria atual aparece marcada e a aula é salva com ela", async () => {
    vi.mocked(listarAulasPorDepartamento).mockResolvedValueOnce([
      aula(18, { tema: "Aula antiga", materiaId: 3, nomeMateria: "Juízes" }),
    ] as any);
    const { wrapper } = await montar();
    wrapperAtual = wrapper;

    await acionarNoMenu(wrapper, "Editar aula");

    expect(nomesDasMaterias(wrapper)).toEqual(["Samuel", "Reis", "Juízes (inativa)"]);
    document.querySelector<HTMLButtonElement>('[data-testid="aula-salvar"]')!.click();
    await flushPromises();
    expect(vi.mocked(atualizarAula).mock.calls[0]![1]).toMatchObject({ MateriaId: 3 });
  });

  // Corretiva G4: a validação local fica junto ao campo (sem toast) e o erro de regra da
  // API aparece dentro do diálogo, nunca no topo da página, e some ao alterar um campo.
  it("Nova aula: campos obrigatórios junto ao campo; 400 da API no topo do diálogo, nada na página", async () => {
    const JA_EXISTE = "Já existe uma aula nesta data para esta turma.";
    vi.mocked(criarAula).mockRejectedValueOnce({ response: { status: 400, data: { mensagem: JA_EXISTE } } });
    const { wrapper } = await montar();
    wrapperAtual = wrapper;

    await wrapper.get('[data-testid="aulas-nova"]').trigger("click");
    await flushPromises();
    // A data vem com hoje (decisão H): apagada, o campo pede a data.
    wrapper.findAllComponents(Calendar).find((c) => c.props("inputId") === "aula-data")!
      .vm.$emit("update:modelValue", null);
    await flushPromises();

    const salvar = () => document.querySelector<HTMLButtonElement>('[data-testid="aula-salvar"]')!.click();
    salvar();
    await flushPromises();
    expect(criarAula).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="aula-data-erro"]')!.textContent).toContain("Informe a data da aula.");

    // Preenche os três obrigatórios: data pelo componente, matéria e professor pelos Dropdowns.
    wrapper.findAllComponents(Calendar).find((c) => c.props("inputId") === "aula-data")!
      .vm.$emit("update:modelValue", new Date(2026, 9, 25));
    wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "aula-materia")!
      .vm.$emit("update:modelValue", 1);
    wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "aula-professor")!
      .vm.$emit("update:modelValue", 10);
    await flushPromises();
    expect(document.querySelector('[data-testid="aula-data-erro"]')).toBeNull();

    salvar();
    await flushPromises();
    expect(criarAula).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-testid="aula-dialogo-erro"]')!.textContent).toContain(JA_EXISTE);
    expect(wrapper.text()).not.toContain(JA_EXISTE);

    const campoTema = document.querySelector<HTMLInputElement>('[data-testid="aula-tema"]')!;
    campoTema.value = "Tema novo";
    campoTema.dispatchEvent(new Event("input"));
    await flushPromises();
    expect(document.querySelector('[data-testid="aula-dialogo-erro"]')).toBeNull();
  });
});

describe("PaginaAulasTurma — situação na URL (quarto grupo)", () => {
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
  it("a situação vem do endereço e volta para ele; a busca não vai para o endereço", async () => {
    const { wrapper } = await montar("/departamentos/7/aulas?situacao=pendentes");
    const filtro = wrapper.findAllComponents(Dropdown).find((d) => d.props("placeholder") === "Todas as situações")!;
    expect(filtro.props("modelValue")).toBe("Pendentes");

    await wrapper.get('input[placeholder="Buscar aula"]').setValue("Atos");
    await filtro.vm.$emit("update:modelValue", "NaoRealizada");
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.query).toEqual({ situacao: "nao-realizadas" });
    wrapper.unmount();
  });
});

// Revisão de usabilidade (13/12/2026), AU1 e AU2: a turma sem aula diz o próximo passo
// (antes culpava uma busca que não existia) e o aviso de pendências não usa "(s)".
describe("PaginaAulasTurma — turma sem aula e aviso de pendências", () => {
  afterEach(() => {
    compacta.value = true;
    document.body.innerHTML = "";
  });

  it.each([true, false])("turma sem nenhuma aula (cartões: %s): mensagem com o próximo passo", async (celular) => {
    compacta.value = celular;
    vi.mocked(listarAulasPorDepartamento).mockResolvedValueOnce([]);
    const { wrapper } = await montar();

    expect(wrapper.get('[data-testid="aulas-vazio"]').text()).toBe(
      "Esta turma ainda não tem aulas. Use Nova aula para criar a aula e fazer a chamada.",
    );
    expect(wrapper.find('button[aria-label="Nova aula"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it("com aulas, a busca que esconde todas mantém a mensagem da busca", async () => {
    const { wrapper } = await montar();

    await wrapper.get('input[placeholder="Buscar aula"]').setValue("zzz");
    await flushPromises();
    expect(wrapper.get('[data-testid="aulas-vazio"]').text()).toBe("Nenhuma aula encontrada para a busca ou o filtro.");
    wrapper.unmount();
  });

  it("aviso de pendências no singular e no plural, sem (s)", async () => {
    vi.mocked(listarAulasPorDepartamento).mockResolvedValueOnce([
      aula(3, { pendenteFechamento: true }),
    ] as never);
    const um = await montar();
    expect(um.wrapper.text()).toContain(
      "1 aula já passou e segue Em aberto. Faça a chamada e consolide, ou marque como Não realizada.",
    );
    um.wrapper.unmount();

    vi.mocked(listarAulasPorDepartamento).mockResolvedValueOnce([
      aula(3, { pendenteFechamento: true }),
      aula(5, { pendenteFechamento: true }),
    ] as never);
    const dois = await montar();
    expect(dois.wrapper.text()).toContain("2 aulas já passaram e seguem Em aberto.");
    expect(dois.wrapper.text()).not.toContain("(s)");
    dois.wrapper.unmount();
  });
});

// Revisão de usabilidade (13/12/2026), decisão H e R2-AU1: a aula nova vem com a data de
// hoje e o professor da equipe quando há um só; a matéria, quando a turma tem uma só ativa.
describe("PaginaAulasTurma — Nova aula preenchida", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("data de hoje e professor único preenchidos; com duas matérias ativas, a matéria fica para escolher", async () => {
    const { wrapper } = await montar();
    await wrapper.get('[data-testid="aulas-nova"]').trigger("click");
    await flushPromises();

    const data = wrapper.findAllComponents(Calendar).find((c) => c.props("inputId") === "aula-data")!;
    const hoje = new Date();
    expect((data.props("modelValue") as Date).toDateString()).toBe(hoje.toDateString());
    const professor = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "aula-professor")!;
    expect(professor.props("modelValue")).toBe(10);
    const materia = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "aula-materia")!;
    expect(materia.props("modelValue")).toBeNull();
    expect(document.querySelector('[data-testid="legenda-obrigatorio"]')).not.toBeNull();
    wrapper.unmount();
  });

  it("com uma só matéria ativa, ela já vem escolhida", async () => {
    vi.mocked(listarMaterias).mockResolvedValueOnce([
      { id: 1, nome: "Samuel", ativo: true, ordemExibicao: 1, departamentoId: 7, nomeDepartamento: "Jovens", criadoEm: "", atualizadoEm: null },
      { id: 3, nome: "Juízes", ativo: false, ordemExibicao: 3, departamentoId: 7, nomeDepartamento: "Jovens", criadoEm: "", atualizadoEm: null },
    ] as never);
    const { wrapper } = await montar();
    await wrapper.get('[data-testid="aulas-nova"]').trigger("click");
    await flushPromises();
    const materia = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "aula-materia")!;
    expect(materia.props("modelValue")).toBe(1);
    wrapper.unmount();
  });
});

