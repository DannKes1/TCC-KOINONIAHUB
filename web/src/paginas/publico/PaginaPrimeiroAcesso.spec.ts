import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import PrimeVue from "primevue/config";
import { createMemoryHistory, createRouter } from "vue-router";

import PaginaPrimeiroAcesso from "./PaginaPrimeiroAcesso.vue";
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import { clienteHttp } from "../../aplicacao/servicos/clienteHttp";
import {
  ativarPrimeiroAcessoApi,
  validarPrimeiroAcessoApi,
} from "../../aplicacao/servicos/authServico";

// RF40 / RNF 42.1 / CSU22 (aderência, Entrega A): o primeiro acesso valida o convite,
// exibe o termo com o aviso de aceite obrigatório enquanto a caixa está desmarcada e só
// conclui com senha confirmada e termo aceito.
vi.mock("../../aplicacao/servicos/authServico", () => ({
  validarPrimeiroAcessoApi: vi.fn(async () => ({ email: "maria@teste.com", nomePessoa: "Maria Souza", aceiteVigente: false })),
  ativarPrimeiroAcessoApi: vi.fn(async () => ({})),
}));

vi.mock("../../aplicacao/servicos/termoServico", () => ({
  obterTermoVigente: vi.fn(async () => ({
    versao: "1.0",
    vigenteDesde: "2026-10-01T00:00:00Z",
    texto: "TERMO DE USO E SIGILO DO KOINONIAHUB\n\nTexto de teste.",
    hash: "abc",
    igreja: { nome: "Igreja de Teste", email: null, telefone: null },
  })),
}));

async function montar(consulta: string, comSessaoDe?: string) {
  const pinia = createPinia();
  setActivePinia(pinia);
  if (comSessaoDe) {
    usarAutenticacaoStore().entrar({
      ExpiraEm: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      UsuarioId: 1,
      EmailUsuario: comSessaoDe,
      Perfil: "Admin",
      IgrejaId: 1,
      PessoaId: 1,
    });
  }

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/primeiro-acesso", component: PaginaPrimeiroAcesso },
      { path: "/:pathMatch(.*)*", component: { template: "<div />" } },
    ],
  });
  await router.push(`/primeiro-acesso${consulta}`);
  await router.isReady();

  const wrapper = mount({ template: "<RouterView />" }, {
    global: { plugins: [pinia, router, PrimeVue] },
  });
  await flushPromises();
  return wrapper;
}

describe("PaginaPrimeiroAcesso — convite, termo e senha (RF40, RNF 42.1)", () => {
  beforeEach(() => {
    vi.mocked(validarPrimeiroAcessoApi).mockClear();
    vi.mocked(ativarPrimeiroAcessoApi).mockClear();
  });

  it("sem token: informa link incompleto e não consulta a API", async () => {
    const wrapper = await montar("");

    expect(wrapper.text()).toContain("O link está incompleto. Volte à mensagem e toque no link inteiro.");
    expect(validarPrimeiroAcessoApi).not.toHaveBeenCalled();

    wrapper.unmount();
  });

  it("com token: mostra o e-mail do convite, o termo e o aviso de aceite obrigatório até marcar", async () => {
    const wrapper = await montar("?token=abc");

    expect(validarPrimeiroAcessoApi).toHaveBeenCalledWith("abc");
    // Revisão de usabilidade (13/12/2026), R2-PB2: o e-mail de entrada como texto inteiro.
    expect(wrapper.get('[data-testid="primeiro-acesso-email"]').text()).toBe(
      "Você vai entrar com o e-mail: maria@teste.com",
    );
    expect(wrapper.find('[data-testid="termo-aceite-obrigatorio"]').text()).toBe(
      "Marque a caixa acima para continuar.",
    );
    expect(wrapper.find('[data-testid="primeiro-acesso-concluir"]').attributes("disabled")).toBeDefined();

    await wrapper.find('input[type="checkbox"]').setValue(true);
    await flushPromises();

    expect(wrapper.find('[data-testid="termo-aceite-obrigatorio"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="primeiro-acesso-concluir"]').attributes("disabled")).toBeUndefined();

    wrapper.unmount();
  });

  it("confirmação diferente é recusada; com senha confirmada envia token, senha e versão do termo", async () => {
    const wrapper = await montar("?token=abc");
    await wrapper.find('input[type="checkbox"]').setValue(true);

    await wrapper.find("input#primeiro-acesso-senha").setValue("segredo1");
    await wrapper.find("input#primeiro-acesso-confirmar").setValue("segredo2");
    await wrapper.find('[data-testid="primeiro-acesso-concluir"]').trigger("click");
    await flushPromises();

    expect(ativarPrimeiroAcessoApi).not.toHaveBeenCalled();
    // R2-PB3: o erro fica junto do campo Confirmar senha.
    expect(wrapper.get('[data-testid="primeiro-acesso-erro-confirmacao"]').text()).toBe("As senhas não são iguais.");

    await wrapper.find("input#primeiro-acesso-confirmar").setValue("segredo1");
    await wrapper.find('[data-testid="primeiro-acesso-concluir"]').trigger("click");
    await flushPromises();

    expect(ativarPrimeiroAcessoApi).toHaveBeenCalledWith({
      Token: "abc",
      NovaSenha: "segredo1",
      AceiteTermoVersao: "1.0",
    });
    expect(wrapper.find('[data-testid="primeiro-acesso-sucesso"]').exists()).toBe(true);

    wrapper.unmount();
  });

  it("senha com espaço no fim é recusada sem chamar a API; com espaço no meio vai como foi digitada", async () => {
    const wrapper = await montar("?token=abc");
    await wrapper.find('input[type="checkbox"]').setValue(true);

    await wrapper.find("input#primeiro-acesso-senha").setValue("segredo1 ");
    await wrapper.find("input#primeiro-acesso-confirmar").setValue("segredo1 ");
    await wrapper.find('[data-testid="primeiro-acesso-concluir"]').trigger("click");
    await flushPromises();
    expect(ativarPrimeiroAcessoApi).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("A senha não pode começar nem terminar com espaço.");

    await wrapper.find("input#primeiro-acesso-senha").setValue("segredo 1");
    await wrapper.find("input#primeiro-acesso-confirmar").setValue("segredo 1");
    await wrapper.find('[data-testid="primeiro-acesso-concluir"]').trigger("click");
    await flushPromises();
    expect(ativarPrimeiroAcessoApi).toHaveBeenCalledWith({ Token: "abc", NovaSenha: "segredo 1", AceiteTermoVersao: "1.0" });

    wrapper.unmount();
  });

  // Entrega G (CSU20): conta que já aceitou a versão vigente redefine a senha sem
  // a caixa; o termo continua visível, com o aviso, e a ativação vai sem a versão.
  it("conta com aceite vigente: sem caixa, com o aviso, conclui sem aceite e envia sem a versão do termo", async () => {
    vi.mocked(validarPrimeiroAcessoApi).mockResolvedValueOnce({
      email: "maria@teste.com",
      nomePessoa: "Maria Souza",
      aceiteVigente: true,
    });
    const wrapper = await montar("?token=abc");

    expect(wrapper.text()).toContain("Crie sua senha");
    expect(wrapper.find('[data-testid="termo-texto"]').exists()).toBe(true);
    expect(wrapper.find('input[type="checkbox"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="termo-aceite-dispensado"]').text()).toContain(
      "Você já aceitou a versão vigente deste termo.",
    );
    expect(wrapper.find('[data-testid="termo-aceite-obrigatorio"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="primeiro-acesso-concluir"]').attributes("disabled")).toBeUndefined();

    await wrapper.find("input#primeiro-acesso-senha").setValue("segredo1");
    await wrapper.find("input#primeiro-acesso-confirmar").setValue("segredo1");
    await wrapper.find('[data-testid="primeiro-acesso-concluir"]').trigger("click");
    await flushPromises();

    expect(ativarPrimeiroAcessoApi).toHaveBeenCalledWith({ Token: "abc", NovaSenha: "segredo1" });
    expect(wrapper.find('[data-testid="primeiro-acesso-sucesso"]').exists()).toBe(true);

    wrapper.unmount();
  });
});

// CSU22: o link do convite aberto num navegador com sessão (por exemplo, o Admin que abre
// o link que acabou de gerar) não leva ao Painel nem ativa nada: a página pede para sair
// antes. Ao sair, a sessão é encerrada na API e o convite é validado normalmente.
describe("PaginaPrimeiroAcesso — sessão aberta no navegador (CSU22)", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(validarPrimeiroAcessoApi).mockClear();
    vi.mocked(ativarPrimeiroAcessoApi).mockClear();
  });

  it("com sessão: avisa quem está conectado e não valida o convite", async () => {
    const wrapper = await montar("?token=abc", "admin@igreja.com");

    const aviso = wrapper.get('[data-testid="primeiro-acesso-sessao-aberta"]');
    expect(aviso.text()).toContain("Você está conectado(a) como admin@igreja.com.");
    expect(aviso.text()).toContain("Para ativar este convite, saia da sua conta antes.");
    // O convite ainda não foi validado nesse ponto: o aviso não promete que ele vale.
    expect(aviso.text()).not.toContain("continua valendo");
    expect(validarPrimeiroAcessoApi).not.toHaveBeenCalled();
    expect(wrapper.find('[data-testid="primeiro-acesso-concluir"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it("Sair e ativar o convite: encerra a sessão, valida o convite e mostra o formulário", async () => {
    const logout = vi.spyOn(clienteHttp, "post").mockResolvedValue({ data: null } as never);
    const wrapper = await montar("?token=abc", "admin@igreja.com");

    await wrapper.get('[data-testid="primeiro-acesso-sair"]').trigger("click");
    await flushPromises();

    expect(logout).toHaveBeenCalledWith("/api/auth/logout");
    expect(usarAutenticacaoStore().autenticado).toBe(false);
    expect(validarPrimeiroAcessoApi).toHaveBeenCalledWith("abc");
    expect(wrapper.find('[data-testid="primeiro-acesso-sessao-aberta"]').exists()).toBe(false);
    expect(wrapper.text()).toContain("Olá, Maria Souza!");
    expect(wrapper.find('[data-testid="primeiro-acesso-concluir"]').exists()).toBe(true);

    logout.mockRestore();
    wrapper.unmount();
  });

  it("Voltar ao sistema leva ao Painel sem encerrar a sessão", async () => {
    const wrapper = await montar("?token=abc", "admin@igreja.com");
    const router = (wrapper.vm as unknown as { $router: { currentRoute: { value: { path: string } } } }).$router;

    await wrapper.get('[data-testid="primeiro-acesso-voltar"]').trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.path).toBe("/");
    expect(usarAutenticacaoStore().autenticado).toBe(true);

    wrapper.unmount();
  });
});

// Revisão de usabilidade (13/12/2026), R2-PB1, R2-PB3 e R2-PB9: o texto fala com o membro, a
// regra da senha fica sob o campo e o link que não vale tem a frase para o membro.
describe("PaginaPrimeiroAcesso — textos para o membro", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(validarPrimeiroAcessoApi).mockClear();
  });

  it("saudação para o membro, regra da senha sob o campo e rodapé KoinoniaHub", async () => {
    const wrapper = await montar("?token=abc");
    expect(wrapper.text()).toContain(
      "Olá, Maria Souza! Crie sua senha para entrar no KoinoniaHub, o sistema da Escola Bíblica Dominical da igreja.",
    );
    expect(wrapper.text()).not.toContain("administrador");
    expect(wrapper.get('[data-testid="primeiro-acesso-regra-senha"]').text()).toBe("Mínimo de 6 caracteres.");
    expect(wrapper.text()).toContain("Sua senha é pessoal. Ninguém da igreja consegue ver.");
    expect(wrapper.get('[data-testid="moldura-rodape"]').text()).toBe("KoinoniaHub © 2026");
    wrapper.unmount();
  });

  it("link recusado pela API (400): a frase para o membro, sem a mensagem técnica", async () => {
    vi.mocked(validarPrimeiroAcessoApi).mockRejectedValueOnce({
      response: { status: 400, data: { mensagem: "Convite inválido ou já utilizado. Solicite um novo link ao administrador." } },
    });
    const wrapper = await montar("?token=abc");
    expect(wrapper.text()).toContain(
      "Este link não vale mais. Ele já foi usado ou passou do prazo. Peça um novo link à secretaria da igreja.",
    );
    expect(wrapper.text()).not.toContain("Convite inválido");
    wrapper.unmount();
  });
});

