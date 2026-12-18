import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";

import MenuLateral from "./MenuLateral.vue";
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import { clienteHttp } from "../../aplicacao/servicos/clienteHttp";

// Registro do projeto, 7.2, "Menu lateral por perfil": Professor não vê Pessoas nem Usuários;
// Usuario vê só Painel, Minhas Turmas e Meus Dados. Etapa 6.2: "Igreja" (RF44) só
// para o Admin.
async function montarComPerfil(perfil: string, caminho = "/") {
  const pinia = createPinia();
  setActivePinia(pinia);

  const autenticacao = usarAutenticacaoStore();
  autenticacao.entrar({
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
  await router.push(caminho);
  await router.isReady();

  return mount(MenuLateral, { global: { plugins: [pinia, router] } });
}

function itensDoMenu(wrapper: ReturnType<typeof mount>) {
  return wrapper
    .findAll("a.sidebar-link")
    .map((a) => a.text().trim());
}

describe("MenuLateral por perfil", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("Admin vê todos os itens, inclusive Pessoas, Usuários e Igreja", async () => {
    const itens = itensDoMenu(await montarComPerfil("Admin"));

    // Revisão de usabilidade (13/12/2026), NV5: agrupado por assunto.
    expect(itens).toEqual([
      "Painel",
      "Turmas EBD",
      "Minhas Turmas",
      "Relatórios EBD",
      "Pessoas",
      "Usuários",
      "Igreja",
      "Meus Dados",
    ]);
  });

  it("Pastor e Superintendente veem Pessoas, mas não Usuários nem Igreja", async () => {
    for (const perfil of ["Pastor", "Superintendente"]) {
      const itens = itensDoMenu(await montarComPerfil(perfil));

      expect(itens).toContain("Pessoas");
      expect(itens).not.toContain("Usuários");
      expect(itens).not.toContain("Igreja");
      expect(itens).toContain("Relatórios EBD");
      expect(itens).toContain("Turmas EBD");
    }
  });

  it("Os perfis administrativos continuam com a seção EBD e Turmas EBD", async () => {
    for (const perfil of ["Admin", "Pastor", "Superintendente"]) {
      const wrapper = await montarComPerfil(perfil);

      expect(wrapper.findAll(".sidebar-secao").map((s) => s.text())).toContain("EBD");
      expect(itensDoMenu(wrapper)).toContain("Turmas EBD");
    }
  });

  // Ajuste B1: o Professor não vê Turmas EBD nem o título de seção EBD; abre as turmas
  // dele por Minhas Turmas ou pelo Painel (CSU17, FA1).
  it("Professor não vê Pessoas, Usuários, Igreja nem Turmas EBD", async () => {
    const wrapper = await montarComPerfil("Professor");

    expect(itensDoMenu(wrapper)).toEqual([
      "Painel",
      "Minhas Turmas",
      "Relatórios EBD",
      "Meus Dados",
    ]);
    expect(wrapper.findAll(".sidebar-secao")).toHaveLength(0);
  });

  it("Usuario vê só Painel, Minhas Turmas e Meus Dados", async () => {
    const itens = itensDoMenu(await montarComPerfil("Usuario"));

    expect(itens).toEqual(["Painel", "Minhas Turmas", "Meus Dados"]);
  });
});

// CSU03 (Realizar Logout): Sair no menu limpa o estado local, aciona o encerramento da
// sessão na API e leva à tela de login. O cookie expirado e o 401 seguinte estão no xUnit
// RF2_LogoutTests; o percurso no navegador, no E2E-10.
describe("MenuLateral — Sair (CSU03)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("Sair limpa a sessão, chama o logout da API e volta para o login", async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const autenticacao = usarAutenticacaoStore();
    autenticacao.entrar({
      ExpiraEm: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      UsuarioId: 1,
      EmailUsuario: "professor@teste.com",
      Perfil: "Professor",
      IgrejaId: 1,
      PessoaId: 1,
    });
    const logout = vi.spyOn(clienteHttp, "post").mockResolvedValue({ data: null } as never);

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/", component: { template: "<div />" } },
        { path: "/login", component: { template: "<div />" } },
      ],
    });
    await router.push("/");
    await router.isReady();
    const wrapper = mount(MenuLateral, { global: { plugins: [pinia, router] } });

    expect(autenticacao.autenticado).toBe(true);
    await wrapper.get("button.sidebar-sair").trigger("click");
    await flushPromises();

    expect(autenticacao.autenticado).toBe(false);
    expect(localStorage).toHaveLength(0);
    expect(logout).toHaveBeenCalledWith("/api/auth/logout");
    expect(router.currentRoute.value.path).toBe("/login");

    logout.mockRestore();
    wrapper.unmount();
  });
});


// Revisão de usabilidade (13/12/2026), NV1, NV2 e NV5: o cartão diz "Escola Bíblica
// Dominical" para todos, a gestão vê as seções EBD, Cadastros e Minha conta, e o item
// fica marcado também nas subpáginas.
describe("MenuLateral — seções e item marcado", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const ativo = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll("a.sidebar-link.ativo").map((a) => a.text().trim());

  it("cartão sem 'Painel Administrativo'; seções só para a gestão", async () => {
    const admin = await montarComPerfil("Admin");
    expect(admin.text()).toContain("Escola Bíblica Dominical");
    expect(admin.text()).not.toContain("Painel Administrativo");
    expect(admin.findAll(".sidebar-secao").map((s) => s.text())).toEqual(["EBD", "Cadastros", "Minha conta"]);

    const aluno = await montarComPerfil("Usuario");
    expect(aluno.text()).not.toContain("Painel Administrativo");
    expect(aluno.text()).not.toContain("Gestão");
    expect(aluno.findAll(".sidebar-secao")).toHaveLength(0);
  });

  it("página da turma marca Turmas EBD para a gestão e Minhas Turmas para o Professor", async () => {
    expect(ativo(await montarComPerfil("Admin", "/departamentos/7/aulas"))).toEqual(["Turmas EBD"]);
    expect(ativo(await montarComPerfil("Admin", "/aulas/30/chamada"))).toEqual(["Turmas EBD"]);
    expect(ativo(await montarComPerfil("Professor", "/departamentos/7/aulas"))).toEqual(["Minhas Turmas"]);
  });

  // Testes manuais das telas 8 a 11 (16/12/2026): a consulta do Termo marca Meus Dados.
  it("a consulta do Termo marca Meus Dados", async () => {
    expect(ativo(await montarComPerfil("Professor", "/meus-dados/termo"))).toEqual(["Meus Dados"]);
  });

  it("Minha frequência marca Minhas Turmas; os Relatórios marcam Relatórios EBD; o Painel só na raiz", async () => {
    expect(ativo(await montarComPerfil("Usuario", "/departamentos/7/minha-frequencia"))).toEqual(["Minhas Turmas"]);
    // 17/12/2026: também para a gestão (antes marcava Turmas EBD pelo prefixo /departamentos).
    expect(ativo(await montarComPerfil("Admin", "/departamentos/7/minha-frequencia"))).toEqual(["Minhas Turmas"]);
    expect(ativo(await montarComPerfil("Professor", "/departamentos/7/minha-frequencia"))).toEqual(["Minhas Turmas"]);
    // A página da turma continua marcando Turmas EBD para a gestão.
    expect(ativo(await montarComPerfil("Admin", "/departamentos/7/matriculas"))).toEqual(["Turmas EBD"]);
    expect(ativo(await montarComPerfil("Professor", "/relatorios/ebd"))).toEqual(["Relatórios EBD"]);
    expect(ativo(await montarComPerfil("Admin", "/"))).toEqual(["Painel"]);
  });
});
