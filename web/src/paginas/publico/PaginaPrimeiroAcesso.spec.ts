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

    expect(wrapper.text()).toContain("Link incompleto. Abra exatamente o link de convite que você recebeu.");
    expect(validarPrimeiroAcessoApi).not.toHaveBeenCalled();

    wrapper.unmount();
  });

  it("com token: mostra o e-mail do convite, o termo e o aviso de aceite obrigatório até marcar", async () => {
    const wrapper = await montar("?token=abc");

    expect(validarPrimeiroAcessoApi).toHaveBeenCalledWith("abc");
    expect((wrapper.find("input#primeiro-acesso-email").element as HTMLInputElement).value).toBe("maria@teste.com");
    expect(wrapper.find('[data-testid="termo-aceite-obrigatorio"]').text()).toBe(
      "O aceite do termo é obrigatório para concluir.",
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
    expect(wrapper.text()).toContain("A confirmação da senha não confere.");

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

  // Entrega G (CSU20): conta que já aceitou a versão vigente redefine a senha sem
  // a caixa; o termo continua visível, com o aviso, e a ativação vai sem a versão.
  it("conta com aceite vigente: sem caixa, com o aviso, conclui sem aceite e envia sem a versão do termo", async () => {
    vi.mocked(validarPrimeiroAcessoApi).mockResolvedValueOnce({
      email: "maria@teste.com",
      nomePessoa: "Maria Souza",
      aceiteVigente: true,
    });
    const wrapper = await montar("?token=abc");

    expect(wrapper.text()).toContain("Definir senha de acesso");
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
