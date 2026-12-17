import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import PrimeVue from "primevue/config";
import Dropdown from "primevue/dropdown";
import Tooltip from "primevue/tooltip";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaUsuariosLista from "./PaginaUsuariosLista.vue";
import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";
import {
  atualizarUsuario,
  criarUsuario,
  gerarConviteUsuario,
  listarUsuarios,
} from "../../../aplicacao/servicos/usuariosServico";

const { requererConfirmacao } = vi.hoisted(() => ({ requererConfirmacao: vi.fn() }));
vi.mock("primevue/useconfirm", () => ({
  useConfirm: () => ({ require: requererConfirmacao, close: vi.fn() }),
}));

// RF43 / RNF 43.1 (aderência, Entrega A): a coluna Termo da lista de Usuários mostra a
// situação do aceite na tag e, abaixo, a data e hora do aceite; conta sem aceite fica
// "Pendente" sem data.
const ACEITO_EM = "2026-10-01T12:34:00Z";
const ANTERIOR_EM = "2026-09-10T08:05:00Z";

function usuario(id: number, email: string, aceiteTermo: unknown) {
  return {
    id,
    igrejaId: 1,
    email,
    perfil: "Professor",
    ativo: true,
    pessoaId: id,
    nomePessoa: `Pessoa ${id}`,
    convitePendente: false,
    aceiteTermo,
  };
}

vi.mock("../../../aplicacao/servicos/usuariosServico", () => ({
  listarUsuarios: vi.fn(async () => [
    usuario(1, "aceito@teste.com", { versao: "1.0", aceitoEm: ACEITO_EM, meio: "web", vigente: true }),
    usuario(2, "pendente@teste.com", null),
    usuario(3, "anterior@teste.com", { versao: "0.9", aceitoEm: ANTERIOR_EM, meio: "web", vigente: false }),
  ]),
  obterUsuario: vi.fn(),
  criarUsuario: vi.fn(),
  atualizarUsuario: vi.fn(),
  gerarConviteUsuario: vi.fn(),
}));

// Uma pessoa sem conta (id 10), com e-mail no cadastro, para o diálogo Novo usuário.
vi.mock("../../../aplicacao/servicos/pessoasServico", () => ({
  listarPessoas: vi.fn(async () => [
    { id: 10, nome: "Pessoa Dez", email: "dez@teste.com", situacao: "Ativo", possuiConta: false },
  ]),
}));

function quando(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

let roteadorAtual: ReturnType<typeof createRouter>;

async function montar(endereco = "/usuarios") {
  const pinia = createPinia();
  setActivePinia(pinia);
  usarAutenticacaoStore().entrar({
    ExpiraEm: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    UsuarioId: 1,
    EmailUsuario: "admin@teste.com",
    Perfil: "Admin",
    IgrejaId: 1,
  });

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/usuarios", component: PaginaUsuariosLista }],
  });
  await router.push(endereco);
  roteadorAtual = router;
  await router.isReady();

  const wrapper = mount({ template: "<RouterView />" }, {
    attachTo: document.body,
    global: { plugins: [pinia, router, PrimeVue], directives: { tooltip: Tooltip } },
  });
  await flushPromises();
  return wrapper;
}

describe("PaginaUsuariosLista — coluna Termo (RF43, RNF 43.1)", () => {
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
  });

  // Revisão de usabilidade (13/12/2026): a coluna Termo virou "Acesso", com uma etiqueta
  // só e a linha do aceite com a versão e a data e hora (RNF 43.1).
  it("coluna Acesso: versão e data e hora do aceite; Termo pendente sem data; versão anterior", async () => {
    const wrapper = await montar();

    expect(wrapper.findAll("thead th").map((th) => th.text().trim())).toEqual(["Pessoa", "Perfil", "Acesso", "Ações"]);
    const linhas = wrapper.findAll("tbody tr");
    const porEmail = Object.fromEntries(linhas.map((l) => [l.text().includes("aceito@") ? "aceito" : l.text().includes("pendente@") ? "pendente" : "anterior", l]));
    expect(Object.keys(porEmail).sort()).toEqual(["aceito", "anterior", "pendente"]);

    const celulaAcesso = (linha: (typeof linhas)[number]) => linha.findAll("td")[2]!;

    const aceito = celulaAcesso(porEmail["aceito"]!);
    expect(aceito.find(".p-tag").exists()).toBe(false);
    expect(aceito.find('[data-testid="usuario-termo-data"]').text()).toBe(`Termo v1.0 aceito em ${quando(ACEITO_EM)}`);

    const pendente = celulaAcesso(porEmail["pendente"]!);
    expect(pendente.find(".p-tag").text()).toBe("Termo pendente");
    expect(pendente.find(".p-tag").classes()).toContain("p-tag-warn");
    expect(pendente.find('[data-testid="usuario-termo-data"]').exists()).toBe(false);

    const anterior = celulaAcesso(porEmail["anterior"]!);
    expect(anterior.find(".p-tag").text()).toBe("Termo de versão anterior");
    expect(anterior.find('[data-testid="usuario-termo-data"]').text()).toBe(`Termo v0.9 aceito em ${quando(ANTERIOR_EM)}`);

    // Ajuste de 14/12/2026: uma cor por perfil, o Professor no verde das outras telas.
    expect(porEmail["aceito"]!.findAll("td")[1]!.find(".p-tag").classes()).toContain("p-tag-success");

    wrapper.unmount();
  });
});

// Corretiva G2 (RNF 13.5, RF14): um e-mail por pessoa. Novo usuário vem com o e-mail da
// pessoa escolhida; Editar usuário permite trocar o e-mail de acesso, que só vai no PATCH
// quando muda. Os diálogos são teleportados para o body.
describe("PaginaUsuariosLista — e-mail da conta (Corretiva G2)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    vi.mocked(atualizarUsuario).mockClear();
  });

  it("Novo usuário: ao escolher a pessoa, o e-mail dela vem preenchido", async () => {
    const wrapper = await montar();

    await wrapper.find('button[aria-label="Novo usuário"]').trigger("click");
    await flushPromises();

    const pessoa = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "usuario-criacao-pessoa");
    expect(pessoa).toBeDefined();
    pessoa!.vm.$emit("update:modelValue", 10);
    await flushPromises();

    expect(document.querySelector<HTMLInputElement>("#usuario-criacao-email")!.value).toBe("dez@teste.com");
    expect(document.querySelector('[data-testid="usuario-criacao-email-dica"]')!.textContent).toContain(
      "O e-mail fica também no cadastro da pessoa.",
    );

    wrapper.unmount();
  });

  it("Editar usuário: o e-mail é editável e só vai no PATCH quando muda", async () => {
    const wrapper = await montar();

    // Primeira linha (ordem por e-mail): aceito@teste.com, id 1.
    await wrapper.findAll('[data-testid="usuario-editar"]')[0]!.trigger("click");
    await flushPromises();

    const campo = document.querySelector<HTMLInputElement>("#usuario-edicao-email")!;
    expect(campo.disabled).toBe(false);
    expect(campo.value).toBe("aceito@teste.com");

    document.querySelector<HTMLButtonElement>('[data-testid="usuario-salvar"]')!.click();
    await flushPromises();
    expect(atualizarUsuario).toHaveBeenCalledWith(1, { Perfil: "Professor", Ativo: true });

    await wrapper.findAll('[data-testid="usuario-editar"]')[0]!.trigger("click");
    await flushPromises();
    const campoDeNovo = document.querySelector<HTMLInputElement>("#usuario-edicao-email")!;
    campoDeNovo.value = "Novo.Email@teste.com";
    campoDeNovo.dispatchEvent(new Event("input"));
    await flushPromises();

    document.querySelector<HTMLButtonElement>('[data-testid="usuario-salvar"]')!.click();
    await flushPromises();
    expect(atualizarUsuario).toHaveBeenLastCalledWith(1, { Perfil: "Professor", Ativo: true, Email: "novo.email@teste.com" });

    wrapper.unmount();
  });
});

// Corretiva G3: o erro da API ao salvar aparece dentro do diálogo — no topo quando a API
// devolve só a mensagem (400 `{ mensagem }`), junto ao campo quando devolve o campo
// (`errors` do ValidationProblemDetails) — nunca no topo da página, e some ao alterar um
// campo ou ao fechar o diálogo.
describe("PaginaUsuariosLista — erro da API dentro do diálogo (Corretiva G3)", () => {
  const EM_USO = "Este e-mail já está em uso por outra pessoa.";
  const rejeicao = (data: unknown) => ({ response: { status: 400, data } });

  beforeEach(() => {
    document.body.innerHTML = "";
    vi.mocked(criarUsuario).mockReset();
    vi.mocked(atualizarUsuario).mockReset();
  });

  function erroCriacao() {
    return document.querySelector('[data-testid="usuario-criacao-erro"]');
  }

  function clicar(testid: string) {
    document.querySelector<HTMLButtonElement>(`[data-testid="${testid}"]`)!.click();
  }

  async function abrirNovoComPessoa(wrapper: Awaited<ReturnType<typeof montar>>) {
    await wrapper.find('button[aria-label="Novo usuário"]').trigger("click");
    await flushPromises();
    const pessoa = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "usuario-criacao-pessoa");
    pessoa!.vm.$emit("update:modelValue", 10);
    await flushPromises();
  }

  it("Novo usuário: 400 com mensagem fica no topo do diálogo, some ao digitar e ao fechar", async () => {
    vi.mocked(criarUsuario).mockRejectedValue(rejeicao({ mensagem: EM_USO }));
    const wrapper = await montar();
    await abrirNovoComPessoa(wrapper);

    clicar("usuario-criacao-salvar");
    await flushPromises();
    expect(criarUsuario).toHaveBeenCalledTimes(1);
    expect(erroCriacao()!.textContent).toContain(EM_USO);
    // Nada no topo da página (o diálogo é teleportado para o body, fora do wrapper).
    expect(wrapper.text()).not.toContain(EM_USO);

    const campo = document.querySelector<HTMLInputElement>("#usuario-criacao-email")!;
    campo.value = "outro@teste.com";
    campo.dispatchEvent(new Event("input"));
    await flushPromises();
    expect(erroCriacao()).toBeNull();

    clicar("usuario-criacao-salvar");
    await flushPromises();
    expect(erroCriacao()).not.toBeNull();

    clicar("usuario-criacao-cancelar");
    await flushPromises();
    await abrirNovoComPessoa(wrapper);
    expect(erroCriacao()).toBeNull();

    wrapper.unmount();
  });

  it("Editar usuário: 400 por campo aparece junto ao e-mail, sem aviso no topo do diálogo", async () => {
    vi.mocked(atualizarUsuario).mockRejectedValue(
      rejeicao({ errors: { Email: ["O campo Email não é um endereço de e-mail válido."] } }),
    );
    const wrapper = await montar();

    await wrapper.findAll('[data-testid="usuario-editar"]')[0]!.trigger("click");
    await flushPromises();
    clicar("usuario-salvar");
    await flushPromises();

    expect(atualizarUsuario).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-testid="usuario-edicao-email-erro"]')!.textContent).toContain(
      "não é um endereço de e-mail válido",
    );
    expect(document.querySelector('[data-testid="usuario-edicao-erro"]')).toBeNull();
    expect(wrapper.text()).not.toContain("Alguns campos enviados são inválidos");

    wrapper.unmount();
  });

  // Corretiva G4: a validação local fica junto ao campo, sem toast.
  it("Novo usuário com senha manual com espaço no fim: erro junto ao campo e a API não é chamada", async () => {
    const wrapper = await montar();
    await abrirNovoComPessoa(wrapper);

    document.querySelector<HTMLInputElement>("#definirSenhaManual")!.click();
    await flushPromises();
    const senha = document.querySelector<HTMLInputElement>("#usuario-criacao-senha")!;
    senha.value = "segredo1 ";
    senha.dispatchEvent(new Event("input"));
    await flushPromises();
    clicar("usuario-criacao-salvar");
    await flushPromises();

    expect(document.querySelector('[data-testid="usuario-criacao-senha-erro"]')!.textContent)
      .toContain("A senha não pode começar nem terminar com espaço.");
    expect(criarUsuario).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("Novo usuário sem pessoa: erro junto ao campo e a API não é chamada", async () => {
    const wrapper = await montar();

    await wrapper.find('button[aria-label="Novo usuário"]').trigger("click");
    await flushPromises();
    clicar("usuario-criacao-salvar");
    await flushPromises();

    expect(document.querySelector('[data-testid="usuario-criacao-pessoa-erro"]')!.textContent)
      .toContain("Selecione a pessoa que será vinculada ao usuário.");
    expect(document.querySelector('[data-testid="usuario-criacao-email-erro"]')!.textContent)
      .toContain("Informe um e-mail de acesso válido.");
    expect(criarUsuario).not.toHaveBeenCalled();

    wrapper.unmount();
  });
});

// CSU19 e RNF 15.3: o aviso da página não pode negar o que o diálogo de criação oferece
// (definir a senha inicial manualmente); a regra absoluta vale para a redefinição de
// acesso, que é sempre por convite.
// Revisão de usabilidade (13/12/2026): a frase sobre a senha (RNF 15.3) saiu do aviso da
// página e foi para o diálogo do link, só quando a conta já tem senha. Decisão I: gerar
// link pede confirmação (o anterior deixa de valer) e fechar sem copiar nem mandar deixa
// um aviso na tela, sem segundo diálogo.
describe("PaginaUsuariosLista — link de acesso (CSU19, CSU20, RNF 15.3, decisão I)", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    requererConfirmacao.mockReset();
    vi.mocked(gerarConviteUsuario).mockReset();
  });

  // Ajuste de 14/12/2026: "Gerar link de acesso" é a única ação além de Editar, então é
  // botão direto na linha, sem ⋮.
  async function gerarLinkDaPrimeira(wrapper: Awaited<ReturnType<typeof montar>>) {
    expect(wrapper.find('[data-testid="menu-acoes"]').exists()).toBe(false);
    await wrapper.findAll('[data-testid="usuario-convite"]')[0]!.trigger("click");
    await flushPromises();
  }

  it("aviso da página em uma frase, sem 'restrito a administradores'", async () => {
    const wrapper = await montar();
    expect(wrapper.text()).toContain(
      "Cada usuário é ligado a uma pessoa já cadastrada. A própria pessoa cria a senha pelo link de acesso.",
    );
    expect(wrapper.text()).not.toContain("restrito a administradores");
    wrapper.unmount();
  });

  it("pede confirmação antes de gerar; só depois chama a API e abre o link com a frase da senha antiga", async () => {
    vi.mocked(gerarConviteUsuario).mockResolvedValue({
      token: "abc", email: "aceito@teste.com", nomePessoa: "Pessoa 1", expiraEm: "2026-12-20T12:00:00Z",
    } as never);
    const wrapper = await montar();

    await gerarLinkDaPrimeira(wrapper);
    expect(requererConfirmacao).toHaveBeenCalledTimes(1);
    const opcoes = requererConfirmacao.mock.calls[0]![0];
    expect(opcoes.message).toBe("Gerar um link para Pessoa 1 criar uma nova senha? A senha atual continua valendo até lá.");
    expect(gerarConviteUsuario).not.toHaveBeenCalled();

    await opcoes.accept();
    await flushPromises();
    expect(gerarConviteUsuario).toHaveBeenCalledWith(1);
    expect(document.querySelector(".p-dialog-title")!.textContent).toBe("Link de acesso de Pessoa 1");
    expect(document.querySelector('[data-testid="convite-senha-antiga"]')!.textContent).toContain(
      "A senha antiga continua valendo até a pessoa criar a nova.",
    );
    wrapper.unmount();
  });

  // Testes manuais de 16/12/2026: link pendente em conta que já tem senha (já aceitou o Termo)
  // não é "Ainda não criou a senha", e o novo link continua sendo de redefinição.
  it("conta com senha e link pendente: 'Link de acesso pendente' e o novo link é de redefinição", async () => {
    vi.mocked(gerarConviteUsuario).mockResolvedValue({
      token: "abc", email: "redefinir@teste.com", nomePessoa: "Pessoa 6", expiraEm: null,
    } as never);
    vi.mocked(listarUsuarios).mockResolvedValueOnce([
      {
        ...usuario(6, "redefinir@teste.com", { versao: "1.0", aceitoEm: ACEITO_EM, meio: "web", vigente: true }),
        convitePendente: true,
      },
    ] as never);
    const wrapper = await montar();

    expect(wrapper.find('[data-testid="usuario-acesso-etiqueta"]').text()).toBe("Link de acesso pendente");
    await gerarLinkDaPrimeira(wrapper);
    await requererConfirmacao.mock.calls[0]![0].accept();
    await flushPromises();
    expect(document.querySelector('[data-testid="convite-senha-antiga"]')!.textContent).toContain(
      "A senha antiga continua valendo até a pessoa criar a nova.",
    );
    wrapper.unmount();
  });

  it("com convite pendente, a confirmação avisa que o link anterior deixa de funcionar", async () => {
    vi.mocked(listarUsuarios).mockResolvedValueOnce([
      { ...usuario(5, "convite@teste.com", null), convitePendente: true },
    ] as never);
    const wrapper = await montar();

    expect(wrapper.find('[data-testid="usuario-acesso-etiqueta"]').text()).toBe("Ainda não criou a senha");
    await gerarLinkDaPrimeira(wrapper);
    const opcoes = requererConfirmacao.mock.calls[0]![0];
    expect(opcoes.message).toBe("Gerar um novo link para Pessoa 5? O link mandado antes deixa de funcionar.");
    expect(opcoes.acceptLabel).toBe("Gerar novo link");
    wrapper.unmount();
  });

  it("fechar sem copiar nem mandar deixa um aviso na tela; depois de copiar, não", async () => {
    vi.mocked(gerarConviteUsuario).mockResolvedValue({
      token: "abc", email: "aceito@teste.com", nomePessoa: "Pessoa 1", expiraEm: null,
    } as never);
    Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => undefined) } });
    const wrapper = await montar();

    await gerarLinkDaPrimeira(wrapper);
    await requererConfirmacao.mock.calls[0]![0].accept();
    await flushPromises();
    document.querySelector<HTMLButtonElement>('[data-testid="convite-fechar"]')!.click();
    await flushPromises();
    // Testes manuais de 16/12/2026: "Gerar link de acesso" é botão direto, não está no ⋮.
    expect(wrapper.get('[data-testid="usuario-link-nao-enviado"]').text()).toContain(
      "O link de acesso de Pessoa 1 não foi copiado nem enviado. Se a pessoa precisar, gere outro em Gerar link de acesso.",
    );
    expect(wrapper.get('[data-testid="usuario-link-nao-enviado"]').text()).not.toContain("⋮");
    expect(requererConfirmacao).toHaveBeenCalledTimes(1);

    await gerarLinkDaPrimeira(wrapper);
    await requererConfirmacao.mock.calls[1]![0].accept();
    await flushPromises();
    expect(wrapper.find('[data-testid="usuario-link-nao-enviado"]').exists()).toBe(false);
    document.querySelector<HTMLButtonElement>('[data-testid="convite-copiar"]')!.click();
    await flushPromises();
    document.querySelector<HTMLButtonElement>('[data-testid="convite-fechar"]')!.click();
    await flushPromises();
    expect(wrapper.find('[data-testid="usuario-link-nao-enviado"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("Novo usuário: frase do perfil escolhido e Salvar e gerar link; com senha manual, Salvar", async () => {
    const wrapper = await montar();
    await wrapper.find('button[aria-label="Novo usuário"]').trigger("click");
    await flushPromises();

    expect(document.querySelector('[data-testid="usuario-criacao-perfil-dica"]')!.textContent).toContain(
      "Vê só os próprios dados e a própria frequência.",
    );
    expect(document.querySelector('[data-testid="usuario-criacao-salvar"]')!.textContent).toContain("Salvar e gerar link");

    const perfil = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "usuario-criacao-perfil")!;
    perfil.vm.$emit("update:modelValue", "Professor");
    await flushPromises();
    expect(document.querySelector('[data-testid="usuario-criacao-perfil-dica"]')!.textContent).toContain("Atribuições");

    document.querySelector<HTMLInputElement>("#definirSenhaManual")!.click();
    await flushPromises();
    expect(document.querySelector('[data-testid="usuario-criacao-salvar"]')!.textContent!.trim()).toBe("Salvar");
    wrapper.unmount();
  });
});

// Decisão do autor de 15/12/2026, regra dos diálogos de Editar: Situação Inativo pede
// confirmação e só grava ao aceitar.
describe("PaginaUsuariosLista — Editar com Situação Inativo", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    requererConfirmacao.mockReset();
    vi.mocked(atualizarUsuario).mockReset();
    vi.mocked(atualizarUsuario).mockResolvedValue(undefined as never);
  });

  // A conta 2 (Pessoa 2) não é a de quem está logado (UsuarioId 1).
  async function abrirEditarDaConta2() {
    const wrapper = await montar();
    await wrapper.findAll('[data-testid="usuario-editar"]')[1]!.trigger("click");
    await flushPromises();
    return wrapper;
  }

  async function escolherInativoESalvar(wrapper: ReturnType<typeof mount>) {
    const status = wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === "usuario-edicao-status");
    status!.vm.$emit("update:modelValue", false);
    await flushPromises();
    document.querySelector<HTMLButtonElement>('[data-testid="usuario-salvar"]')!.click();
    await flushPromises();
  }

  it("Salvar pede 'Inativar conta' e grava ao aceitar", async () => {
    const wrapper = await abrirEditarDaConta2();
    await escolherInativoESalvar(wrapper);

    expect(requererConfirmacao).toHaveBeenCalledTimes(1);
    const opcoes = requererConfirmacao.mock.calls[0]![0];
    expect(opcoes.header).toBe("Inativar conta");
    expect(opcoes.message).toBe("Deseja inativar a conta de Pessoa 2? A pessoa deixa de entrar no sistema.");
    expect(opcoes.acceptLabel).toBe("Inativar");
    expect(atualizarUsuario).not.toHaveBeenCalled();

    opcoes.accept!();
    await flushPromises();
    expect(atualizarUsuario).toHaveBeenCalledWith(2, expect.objectContaining({ Ativo: false }));
    wrapper.unmount();
  });

  it("Cancelar na confirmação não grava e o diálogo continua aberto", async () => {
    const wrapper = await abrirEditarDaConta2();
    await escolherInativoESalvar(wrapper);

    requererConfirmacao.mock.calls[0]![0].reject!();
    await flushPromises();
    expect(atualizarUsuario).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid="usuario-salvar"]')).not.toBeNull();
    wrapper.unmount();
  });

  it("Salvar sem mudar a Situação não pergunta", async () => {
    const wrapper = await abrirEditarDaConta2();
    document.querySelector<HTMLButtonElement>('[data-testid="usuario-salvar"]')!.click();
    await flushPromises();

    expect(requererConfirmacao).not.toHaveBeenCalled();
    expect(atualizarUsuario).toHaveBeenCalledWith(2, expect.objectContaining({ Ativo: true }));
    wrapper.unmount();
  });
});

describe("PaginaUsuariosLista — perfil e situação na URL (quarto grupo)", () => {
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
  it("perfil e situação vêm do endereço e voltam para ele; a busca não vai para o endereço", async () => {
    const wrapper = await montar("/usuarios?perfil=professor&situacao=todos");
    const filtro = (id: string) => wrapper.findAllComponents(Dropdown).find((d) => d.props("labelId") === id)!;
    expect(filtro("usuario-filtro-perfil").props("modelValue")).toBe("Professor");
    expect(filtro("usuario-filtro-status").props("modelValue")).toBeNull();

    await wrapper.get("#usuario-filtro-busca").setValue("ana@");
    await filtro("usuario-filtro-perfil").vm.$emit("update:modelValue", "Admin");
    await filtro("usuario-filtro-status").vm.$emit("update:modelValue", "false");
    await flushPromises();
    expect(roteadorAtual.currentRoute.value.query).toEqual({ perfil: "admin", situacao: "inativos" });
    wrapper.unmount();
  });
});

// Revisão de usabilidade (13/12/2026), US1: no celular, cartões com perfil, a etiqueta de
// acesso, o e-mail inteiro, a linha do aceite, "Editar" e o ⋮.
describe("PaginaUsuariosLista — cartões no celular (US1)", () => {
  function definirTela(compacta: boolean) {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => ({ matches: compacta, addEventListener: () => undefined, removeEventListener: () => undefined }),
    });
  }
  beforeEach(() => {
    document.body.innerHTML = "";
    definirTela(true);
  });
  afterEach(() => definirTela(false));

  it("um cartão por conta, sem tabela, com perfil, acesso e e-mail", async () => {
    const wrapper = await montar();

    expect(wrapper.find("table").exists()).toBe(false);
    const cartoes = wrapper.findAll('[data-testid="usuario-cartao"]');
    expect(cartoes).toHaveLength(3);
    expect(cartoes[0]!.text()).toContain("Professor");
    expect(cartoes[0]!.text()).toContain("aceito@teste.com");
    expect(cartoes[0]!.text()).toContain("Termo v1.0 aceito em");
    expect(cartoes[1]!.get('[data-testid="usuario-acesso-etiqueta"]').text()).toBe("Termo pendente");
    expect(cartoes[0]!.find('[data-testid="usuario-editar"]').text()).toContain("Editar");
    expect(cartoes[0]!.get('[data-testid="usuario-convite"]').text()).toContain("Gerar link de acesso");
    wrapper.unmount();
  });
});
