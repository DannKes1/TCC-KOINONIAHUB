<script setup lang="ts">
import { computed } from "vue";
import { useRouter, useRoute } from "vue-router";
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";

// `emDrawer`: a mesma lista, renderizada dentro do Drawer do celular (Etapa 6.3) —
// ocupa a largura do Drawer e dispensa a borda lateral.
defineProps<{ emDrawer?: boolean }>();

const autenticacao = usarAutenticacaoStore();
const router = useRouter();
const route = useRoute();

const isAdmin = computed(() => autenticacao.isAdmin);

const isAdministrativo = computed(() => autenticacao.isAdministrativo);

// Relatórios EBD (CSU15) exige perfil administrativo ou atribuição na turma; o perfil
// Usuario vê só Painel, Minhas Turmas e Meus Dados (registro do projeto, 7.2). Turmas EBD
// (CSU17) fica só para os perfis administrativos (ajuste B1): o Professor abre as turmas
// dele por Minhas Turmas ou pelo Painel. Pelo endereço, o Professor vai para Minhas Turmas
// (15/12/2026), e a API continua limitando as turmas independentemente do menu.
const isGestor = computed(() => autenticacao.isGestor);

// Revisão de usabilidade (13/12/2026), NV2: o item fica marcado também nas subpáginas
// (antes só no caminho exato). A página da turma e a aula marcam Turmas EBD para a gestão e
// Minhas Turmas para os demais; Minha frequência marca Minhas Turmas.
function comeca(...prefixos: string[]) {
  return prefixos.some((p) => route.path === p || route.path.startsWith(`${p}/`));
}

// Minha frequência fica em /departamentos/:id/minha-frequencia e é aberta por Minhas Turmas ou
// pelo Painel. Em qualquer perfil, marca Minhas Turmas (17/12/2026: antes, para a gestão,
// ficava marcado Turmas EBD, pelo prefixo /departamentos).
const MINHA_FREQUENCIA = /^\/departamentos\/\d+\/minha-frequencia$/;

function estaAtivo(item: string) {
  if (item === "/") return route.path === "/";
  const naMinhaFrequencia = MINHA_FREQUENCIA.test(route.path);
  if (item === "/departamentos") {
    return isAdministrativo.value && !naMinhaFrequencia && comeca("/departamentos", "/aulas");
  }
  if (item === "/minhas-turmas") {
    return (
      naMinhaFrequencia ||
      comeca("/minhas-turmas") ||
      (!isAdministrativo.value && comeca("/departamentos", "/aulas"))
    );
  }
  if (item === "/relatorios") return comeca("/relatorios");
  return comeca(item);
}

function sair() {
  void autenticacao.sair();
  void router.push("/login");
}
</script>

<template>
  <aside class="sidebar-ipb" :class="{ 'sidebar-em-drawer': emDrawer }">
    <!-- NV1: o cartão diz o que é o sistema para todos (antes "Painel Administrativo",
         também para o aluno). O nome da igreja não está na sessão e continua fixo. -->
    <div class="sidebar-igreja">
      <div class="sidebar-igreja-nome">Igreja Presbiteriana</div>
      <div class="sidebar-igreja-sub">Escola Bíblica Dominical</div>
    </div>

    <RouterLink to="/" class="sidebar-link" :class="{ ativo: estaAtivo('/') }">
      <i class="pi pi-home sidebar-icone"></i>
      Painel
    </RouterLink>

    <!-- NV5: a gestão vê os itens por assunto. Professor e aluno, sem títulos de seção. -->
    <template v-if="isAdministrativo">
      <div class="sidebar-secao">EBD</div>

      <RouterLink
        to="/departamentos"
        class="sidebar-link"
        :class="{ ativo: estaAtivo('/departamentos') }"
      >
        <i class="pi pi-sitemap sidebar-icone"></i>
        Turmas EBD
      </RouterLink>
    </template>

    <RouterLink
      to="/minhas-turmas"
      class="sidebar-link"
      :class="{ ativo: estaAtivo('/minhas-turmas') }"
    >
      <i class="pi pi-users sidebar-icone"></i>
      Minhas Turmas
    </RouterLink>

    <RouterLink
      v-if="isGestor"
      to="/relatorios/ebd"
      class="sidebar-link"
      :class="{ ativo: estaAtivo('/relatorios') }"
    >
      <i class="pi pi-chart-bar sidebar-icone"></i>
      Relatórios EBD
    </RouterLink>

    <template v-if="isAdministrativo">
      <div class="sidebar-secao">Cadastros</div>

      <RouterLink
        to="/pessoas"
        class="sidebar-link"
        :class="{ ativo: estaAtivo('/pessoas') }"
      >
        <i class="pi pi-id-card sidebar-icone"></i>
        Pessoas
      </RouterLink>

      <RouterLink
        v-if="isAdmin"
        to="/usuarios"
        class="sidebar-link"
        :class="{ ativo: estaAtivo('/usuarios') }"
      >
        <i class="pi pi-user-edit sidebar-icone"></i>
        Usuários
      </RouterLink>

      <!-- RF44 / CSU24: dados cadastrais da igreja, só para o Admin (RNF 44.1). -->
      <RouterLink
        v-if="isAdmin"
        to="/igreja"
        class="sidebar-link"
        :class="{ ativo: estaAtivo('/igreja') }"
        data-testid="menu-igreja"
      >
        <i class="pi pi-building sidebar-icone"></i>
        Igreja
      </RouterLink>

      <div class="sidebar-secao">Minha conta</div>
    </template>

    <RouterLink
      to="/meus-dados"
      class="sidebar-link"
      :class="{ ativo: estaAtivo('/meus-dados') }"
    >
      <i class="pi pi-user sidebar-icone"></i>
      Meus Dados
    </RouterLink>

    <div class="sidebar-spacer"></div>

    <button class="sidebar-sair" @click="sair">
      <i class="pi pi-sign-out"></i>
      Sair
    </button>
  </aside>
</template>

<style scoped>
.sidebar-ipb {
  width: var(--sidebar-w, 272px);
  background: var(--ipb-branco, #fff);
  border-right: 1px solid var(--ipb-cinza-borda, #e2e2e2);
  display: flex;
  flex-direction: column;
  padding: 20px 14px;
  gap: 4px;
  overflow-y: auto;
}

.sidebar-em-drawer {
  width: 100%;
  min-height: 100%;
  border-right: none;
  padding-top: 8px;
}

/* No Drawer os itens viram alvos de toque (≥ 44 px de altura). */
.sidebar-em-drawer .sidebar-link,
.sidebar-em-drawer .sidebar-sair {
  min-height: 44px;
  padding-top: 12px;
  padding-bottom: 12px;
  font-size: 15px;
}

.sidebar-igreja {
  padding: 14px;
  background: var(--ipb-verde-bg, #edf5f0);
  border-radius: var(--radius-md, 10px);
  border-left: 4px solid var(--ipb-verde, #234f32);
  margin-bottom: 12px;
}

.sidebar-igreja-nome {
  font-family: var(--font-display, Georgia);
  font-weight: 700;
  font-size: 14px;
  color: var(--ipb-verde-escuro, #1a3b25);
}

.sidebar-igreja-sub {
  font-size: 11px;
  color: var(--ipb-cinza-claro, #7a7a7a);
  margin-top: 2px;
}

.sidebar-secao {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 1.2px;
  color: var(--ipb-cinza-claro, #7a7a7a);
  font-weight: 600;
  padding: 14px 14px 4px;
}

.sidebar-link {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--radius-sm, 6px);
  text-decoration: none;
  color: var(--ipb-cinza, #4d4d4d);
  font-size: 14px;
  font-weight: 500;
  /* Só o que muda no :hover e no .ativo. */
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    font-weight 0.15s ease,
    box-shadow 0.15s ease;
}

.sidebar-link:hover {
  background: var(--ipb-verde-bg, #edf5f0);
  color: var(--ipb-verde, #234f32);
}

.sidebar-link.ativo {
  background: var(--ipb-verde, #234f32);
  color: #fff;
  font-weight: 600;
  box-shadow: var(--shadow-card);
}

.sidebar-icone {
  width: 20px;
  text-align: center;
  font-size: 15px;
}

.sidebar-spacer {
  flex: 1;
}

.sidebar-sair {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: var(--radius-sm, 6px);
  border: 1px solid var(--ipb-cinza-borda, #e2e2e2);
  background: transparent;
  color: var(--ipb-cinza-claro, #7a7a7a);
  cursor: pointer;
  font-size: 13px;
  font-family: var(--font-body, sans-serif);
  /* Só o que muda no :hover. */
  transition:
    border-color 0.15s ease,
    color 0.15s ease;
}

.sidebar-sair:hover {
  border-color: var(--ipb-erro, #b83232);
  color: var(--ipb-erro, #b83232);
}
</style>
