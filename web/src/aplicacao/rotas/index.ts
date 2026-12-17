import { createRouter, createWebHistory } from "vue-router";
import type { RouteRecordRaw } from "vue-router";
import { aplicarGuardas } from "./guardas";
import { registrarOrigem } from "./origemNavegacao";
import { usarAutenticacaoStore } from "../armazenamentos/autenticacaoStore";
import PaginaMeusDados from "../../paginas/privado/meus-dados/PaginaMeusDados.vue";
import PaginaTermoConsulta from "../../paginas/privado/meus-dados/PaginaTermoConsulta.vue";
import PaginaLogin from "../../paginas/publico/PaginaLogin.vue";
import PaginaCadastroInicial from "../../paginas/publico/PaginaCadastroInicial.vue";
import PaginaPrimeiroAcesso from "../../paginas/publico/PaginaPrimeiroAcesso.vue";
import PaginaTermo from "../../paginas/privado/PaginaTermo.vue";

import LayoutPrincipal from "../../components/layout/LayoutPrincipal.vue";
import PaginaPainel from "../../paginas/privado/PaginaPainel.vue";
import PaginaDepartamentosLista from "../../paginas/privado/departamentos/PaginaDepartamentosLista.vue";
import PaginaTurma from "../../paginas/privado/departamentos/PaginaTurma.vue";
import PaginaPessoasLista from "../../paginas/privado/pessoas/PaginaPessoasLista.vue";
import PaginaUsuariosLista from "../../paginas/privado/usuarios/PaginaUsuariosLista.vue";
import PaginaIgreja from "../../paginas/privado/igreja/PaginaIgreja.vue";
import PaginaMinhasTurmas from "../../paginas/privado/PaginaMinhasTurmas.vue";
import PaginaMatriculasTurma from "../../paginas/privado/matriculas/PaginaMatriculasTurma.vue";
import PaginaMateriasTurma from "../../paginas/privado/materias/PaginaMateriasTurma.vue";
import PaginaAulasTurma from "../../paginas/privado/aulas/PaginaAulasTurma.vue";
import PaginaChamadaAula from "../../paginas/privado/chamada/PaginaChamadaAula.vue";
import PaginaRelatoriosEbd from "../../paginas/privado/relatorios/PaginaRelatoriosEbd.vue";
import PaginaAtribuicoesDepartamento from "../../paginas/privado/atribuicoes/PaginaAtribuicoesDepartamento.vue";
import PaginaPresencasAula from "../../paginas/privado/chamada/PaginaPresencasAula.vue";
import PaginaMinhaFrequencia from "../../paginas/privado/minha-frequencia/PaginaMinhaFrequencia.vue";
const rotas: RouteRecordRaw[] = [
  {
    path: "/login",
    component: PaginaLogin,
    meta: { requerVisitante: true },
  },
  {
    path: "/cadastro-inicial",
    component: PaginaCadastroInicial,
    meta: { requerVisitante: true },
  },
  {
    // CSU22: o link do convite abre mesmo com uma sessão no navegador (por exemplo, o
    // Admin que testa o link que acabou de gerar); a página pede para sair antes de
    // ativar, em vez de a guarda levar ao Painel sem explicação.
    path: "/primeiro-acesso",
    component: PaginaPrimeiroAcesso,
    meta: { aceitaSessaoAberta: true },
  },
  {
    // RNF 2.5 / 13.4: aceite do Termo de Uso e Sigilo após o login. Fica fora do
    // LayoutPrincipal (sem menu) porque é a única tela permitida enquanto o
    // aceite estiver pendente; `telaTermo` libera a rota na guarda. Sem pendência, a guarda
    // leva para a consulta em /meus-dados/termo (16/12/2026).
    path: "/termo",
    component: PaginaTermo,
    meta: { requerAutenticacao: true, telaTermo: true },
  },
  {
    path: "/",
    component: LayoutPrincipal,
    meta: { requerAutenticacao: true },
    children: [
      {
        path: "",
        component: PaginaPainel,
      },
      {
        path: "pessoas",
        component: PaginaPessoasLista,
        meta: { requerAdministrativo: true },
      },
      {
        path: "usuarios",
        component: PaginaUsuariosLista,
        meta: { requerAdmin: true },
      },
      {
        // RF44 / CSU24: dados cadastrais da igreja (só Admin, RNF 44.1).
        path: "igreja",
        component: PaginaIgreja,
        // Revisão de usabilidade (13/12/2026), FD1: Descartar e Salvar na barra fixa.
        meta: { requerAdmin: true, barraAcoes: true },
      },
      {
        // RNF 21.4 e CSU17: Turmas EBD é a listagem da gestão. O perfil Usuário volta a
        // Minhas Turmas com o aviso da guarda, como na Página da Turma. O Professor (fora do
        // menu desde o ajuste B1) vai para Minhas Turmas sem aviso (decisão do autor de
        // 15/12/2026): ele tem acesso às turmas, só que pela tela dele. A guarda geral roda
        // antes deste `beforeEnter`, então o aviso do Usuário não muda.
        path: "departamentos",
        component: PaginaDepartamentosLista,
        meta: { requerGestor: true },
        beforeEnter: () => {
          const autenticacao = usarAutenticacaoStore();
          if (!autenticacao.isAdministrativo) return "/minhas-turmas";
        },
      },
      {
        // RF20 / Etapa 6.4: Página da Turma. As abas são rotas filhas com as URLs
        // que já existiam (…/matriculas, …/materias, …/aulas, …/atribuicoes);
        // `abaDaTurma` faz o PageHeader de cada aba mostrar só as ações. A aba
        // Atribuições é da gestão (CSU18, RNF 21.1). Sem aba na URL, abre Aulas.
        // `requerGestor` (RNF 21.4, 7.1): perfil Usuário volta para Minhas Turmas com
        // um aviso, em vez de carregar a página e receber 403 em cada aba.
        path: "departamentos/:departamentoId",
        component: PaginaTurma,
        meta: { requerGestor: true },
        children: [
          {
            path: "",
            redirect: (to) => ({
              path: `/departamentos/${String(to.params.departamentoId)}/aulas`,
            }),
          },
          {
            path: "matriculas",
            component: PaginaMatriculasTurma,
            meta: { abaDaTurma: true },
          },
          {
            path: "materias",
            component: PaginaMateriasTurma,
            meta: { abaDaTurma: true },
          },
          {
            path: "aulas",
            component: PaginaAulasTurma,
            meta: { abaDaTurma: true },
          },
          {
            path: "atribuicoes",
            component: PaginaAtribuicoesDepartamento,
            meta: { abaDaTurma: true, requerAdministrativo: true },
          },
        ],
      },
      {
        path: "meus-dados",
        component: PaginaMeusDados,
        // Revisão de usabilidade (13/12/2026), FD1: Descartar e Salvar na barra fixa.
        meta: { barraAcoes: true },
      },
      {
        // Testes manuais das telas 8 a 11 (16/12/2026): consulta do Termo por quem já aceitou,
        // dentro do layout, aberta por Meus Dados (o menu marca Meus Dados pelo prefixo).
        path: "meus-dados/termo",
        component: PaginaTermoConsulta,
      },
      {
        path: "minhas-turmas",
        component: PaginaMinhasTurmas,
      },
      {
        path: "departamentos/:departamentoId/minha-frequencia",
        component: PaginaMinhaFrequencia,
      },
      // RNF 21.4: chamada, presenças e relatórios são da área de operação, como a
      // Página da Turma; o perfil Usuário volta a Minhas Turmas com o aviso, em vez de
      // abrir a tela e receber 403 em cada consulta.
      {
        path: "aulas/:aulaId/chamada",
        component: PaginaChamadaAula,
        // Barra de ações sticky (Salvar · Consolidar): o LayoutPrincipal tira o
        // overflow do <main> só aqui.
        meta: { barraAcoes: true, requerGestor: true },
      },
      {
        path: "aulas/:aulaId/presencas",
        component: PaginaPresencasAula,
        meta: { requerGestor: true },
      },
      {
        path: "relatorios/ebd",
        component: PaginaRelatoriosEbd,
        meta: { requerGestor: true },
      },
    ],
  },
  { path: "/:pathMatch(.*)*", redirect: "/" },
];

const router = createRouter({
  history: createWebHistory(),
  routes: rotas,
});

aplicarGuardas(router);
// Ajuste D1: anota a tela de origem para o link de voltar da turma e de Minha frequência.
router.afterEach(registrarOrigem);

export default router;
