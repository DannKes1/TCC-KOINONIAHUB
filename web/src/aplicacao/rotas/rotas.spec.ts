import { createPinia, setActivePinia } from "pinia";

import router from "./index";
import { AVISO_SEM_PERFIL_OPERACIONAL } from "./guardas";
import { usarAutenticacaoStore } from "../armazenamentos/autenticacaoStore";
import { setToastHandler, type ToastPayload } from "../servicos/notificacoes";

// A tela do termo usa uma imagem da pasta public (/sarca-192.png), que o Vitest não
// resolve; aqui só importam as rotas e as guardas, não o conteúdo das telas.
vi.mock("../../paginas/privado/PaginaTermo.vue", () => ({ default: { template: "<div />" } }));

// As rotas reais do sistema com as guardas (guardas.spec usa rotas de exemplo):
// - RNF 21.4: Turmas EBD (/departamentos), a chamada, as presenças da aula e os relatórios
//   exigem perfil gestor, como a Página da Turma; o perfil Usuário volta a Minhas Turmas com
//   o aviso, o Professor e a gestão abrem. A frequência do aluno segue aberta ao Usuário.
// - CSU17 (decisão do autor de 15/12/2026): Turmas EBD é só da gestão. O Professor que digita
//   /departamentos vai para Minhas Turmas, sem aviso. A Página da Turma continua aberta a ele.
// - CSU22: o link do convite (/primeiro-acesso) abre mesmo com uma sessão no navegador,
//   inclusive com o termo pendente, para a página pedir que se saia antes de ativar.
const ROTAS_DE_OPERACAO = ["/departamentos", "/aulas/5/chamada", "/aulas/5/presencas", "/relatorios/ebd"];
const ROTAS_DO_PROFESSOR = ["/departamentos/7/aulas", "/aulas/5/chamada", "/aulas/5/presencas", "/relatorios/ebd"];

function entrarComo(perfil: string, termoPendente = false) {
  usarAutenticacaoStore().entrar({
    ExpiraEm: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    UsuarioId: 1,
    EmailUsuario: `${perfil.toLowerCase()}@teste.com`,
    Perfil: perfil,
    IgrejaId: 1,
    PessoaId: 1,
    TermoPendente: termoPendente,
  });
}

describe("rotas do sistema com as guardas", () => {
  const toasts: ToastPayload[] = [];

  beforeEach(async () => {
    localStorage.clear();
    setActivePinia(createPinia());
    toasts.length = 0;
    setToastHandler((payload) => toasts.push(payload));
    // Parte sempre de uma tela pública, sem depender do teste anterior.
    await router.push("/login");
  });

  it.each(ROTAS_DE_OPERACAO)("%s: perfil Usuário vai para Minhas Turmas com um único aviso", async (rota) => {
    entrarComo("Usuario");

    await router.push(rota);

    expect(router.currentRoute.value.path).toBe("/minhas-turmas");
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({ severity: "warn", summary: "Sem permissão", detail: AVISO_SEM_PERFIL_OPERACIONAL });
  });

  it.each(ROTAS_DE_OPERACAO)("%s: a gestão abre por endereço, sem aviso", async (rota) => {
    entrarComo("Superintendente");

    await router.push(rota);

    expect(router.currentRoute.value.path).toBe(rota);
    expect(toasts).toHaveLength(0);
  });

  it("/departamentos: Professor vai para Minhas Turmas, sem aviso", async () => {
    entrarComo("Professor");

    await router.push("/departamentos?situacao=todas");

    expect(router.currentRoute.value.path).toBe("/minhas-turmas");
    expect(toasts).toHaveLength(0);
  });

  it.each(ROTAS_DO_PROFESSOR)("%s: Professor e gestão abrem por endereço, sem aviso", async (rota) => {
    for (const perfil of ["Professor", "Superintendente"]) {
      // Cada perfil parte do login: navegar para a rota atual não executaria a guarda.
      setActivePinia(createPinia());
      await router.push("/login");
      expect(router.currentRoute.value.path).toBe("/login");
      entrarComo(perfil);

      await router.push(rota);

      expect(router.currentRoute.value.path, perfil).toBe(rota);
    }
    expect(toasts).toHaveLength(0);
  });

  it("frequência do aluno continua aberta ao perfil Usuário", async () => {
    entrarComo("Usuario");

    await router.push("/departamentos/7/minha-frequencia");

    expect(router.currentRoute.value.path).toBe("/departamentos/7/minha-frequencia");
    expect(toasts).toHaveLength(0);
  });

  it("link do convite abre com sessão aberta, mesmo com o termo pendente", async () => {
    entrarComo("Admin", true);

    await router.push("/primeiro-acesso?token=abc");

    expect(router.currentRoute.value.path).toBe("/primeiro-acesso");
    expect(router.currentRoute.value.query.token).toBe("abc");
  });

  it("login continua só para visitante: com sessão, volta ao Painel", async () => {
    entrarComo("Professor");
    await router.push("/minhas-turmas");

    await router.push("/login");

    expect(router.currentRoute.value.path).toBe("/");
  });
});
