<script setup lang="ts">
import { computed, nextTick, onMounted, provide, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import Tabs from "primevue/tabs";
import TabList from "primevue/tablist";
import Tab from "primevue/tab";
import Tag from "primevue/tag";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";

import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";
import { useAsync } from "../../../aplicacao/composables/useAsync";
import { voltarDaTurma } from "../../../aplicacao/rotas/origemNavegacao";
import { plural } from "../../../aplicacao/dominio/plural";

import { obterDepartamento } from "../../../aplicacao/servicos/departamentosServico";
import { listarAlunosDaTurma } from "../../../aplicacao/servicos/matriculasServico";
import { listarMaterias } from "../../../aplicacao/servicos/materiasServico";
import { listarAtribuicoesPorDepartamento } from "../../../aplicacao/servicos/atribuicoesServico";
import { listarAulasPorDepartamento } from "../../../aplicacao/servicos/aulasServico";

import type {
  AtribuicaoVM,
  DepartamentoVM,
} from "../../../aplicacao/modelos/dtos";

// RF20 / CSU08, CSU09, CSU12, CSU18 ("o usuário acessa a turma e abre a opção…"):
// a Página da Turma reúne, em /departamentos/:id, o cabeçalho com os detalhes da
// turma (alunos matriculados, professores atribuídos, matérias e aulas) e as abas
// Alunos · Matérias · Aulas · Atribuições como rotas filhas — as URLs de cada aba são
// as mesmas de antes, então nada que apontava para elas quebra. A aba Atribuições
// só aparece para a gestão (CSU18, RNF 21.1); o professor vê a equipe no cabeçalho
// (RF20, RF23).
const route = useRoute();
const router = useRouter();
const autenticacao = usarAutenticacaoStore();
const { carregando, erro, run } = useAsync();

const departamentoId = computed(() => Number(route.params.departamentoId));

const turma = ref<DepartamentoVM | null>(null);
const totalAlunosAtivos = ref(0);
const totalMaterias = ref(0);
const totalAulasEmAberto = ref(0);
const equipe = ref<AtribuicaoVM[]>([]);

type Aba = { valor: string; rotulo: string };

// Revisão de usabilidade (13/12/2026): Aulas primeiro (a página já abre nela), abas sem
// ícone para as quatro caberem a 360 px.
const abas = computed<Aba[]>(() => {
  const lista: Aba[] = [
    { valor: "aulas", rotulo: "Aulas" },
    { valor: "matriculas", rotulo: "Alunos" },
    { valor: "materias", rotulo: "Matérias" },
  ];
  if (autenticacao.isAdministrativo) {
    lista.push({ valor: "atribuicoes", rotulo: "Atribuições" });
  }
  return lista;
});

// A aba ativa é o último segmento da rota (as filhas são /departamentos/:id/<aba>).
const abaAtual = computed(() => {
  const segmento = String(route.path.split("/").filter(Boolean).pop() ?? "");
  return abas.value.some((a) => a.valor === segmento) ? segmento : "aulas";
});

// A aba em uso fica sempre à vista, mesmo quando a faixa de abas rola para o lado.
watch(
  abaAtual,
  async (valor) => {
    await nextTick();
    document
      .querySelector(`[data-testid="turma-aba-${valor}"]`)
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  },
  { immediate: true },
);

function irParaAba(valor: string | number) {
  const destino = `/departamentos/${departamentoId.value}/${String(valor)}`;
  if (route.path !== destino) void router.push(destino);
}

// Ajuste D1: volta para a tela de origem (Minhas Turmas ou Turmas EBD), que sobrevive à
// troca de aba e à ida e volta da chamada. Sem origem conhecida (endereço digitado, página
// recarregada), a gestão volta para Turmas EBD e o professor/auxiliar para Minhas Turmas.
const voltar = computed(() =>
  voltarDaTurma(departamentoId.value, autenticacao.isAdministrativo),
);

const professores = computed(() =>
  equipe.value
    .filter((a) => (a.funcao || "").toLowerCase() === "professor")
    .map((a) => a.pessoaNome),
);
const carregandoResumo = computed(() => carregando.value && !turma.value);

// O número fica em negrito, separado da palavra (os testes leem só o número).
const textoAlunos = computed(() => (totalAlunosAtivos.value === 1 ? "aluno ativo" : "alunos ativos"));
const textoAulas = computed(() => (totalAulasEmAberto.value === 1 ? "aula em aberto" : "aulas em aberto"));
const textoMaterias = computed(() => plural(totalMaterias.value, "matéria", "matérias"));

const auxiliares = computed(() =>
  equipe.value
    .filter((a) => (a.funcao || "").toLowerCase() === "auxiliar")
    .map((a) => a.pessoaNome),
);

async function carregarResumo() {
  await run(async () => {
    if (!departamentoId.value) throw new Error("Turma inválida.");

    const [dep, alunos, materias, atribuicoes, aulas] = await Promise.all([
      obterDepartamento(departamentoId.value),
      listarAlunosDaTurma(departamentoId.value),
      listarMaterias(departamentoId.value),
      listarAtribuicoesPorDepartamento(departamentoId.value, { ativo: true }),
      listarAulasPorDepartamento(departamentoId.value),
    ]);

    turma.value = dep;
    totalAlunosAtivos.value = alunos.filter((a) => a.matriculaAtiva).length;
    totalMaterias.value = materias.filter((m) => m.ativo).length;
    equipe.value = atribuicoes.filter((a) => a.ativo);
    totalAulasEmAberto.value = aulas.filter((a) => a.situacao === "EmAberto").length;
  }, "Não foi possível carregar a turma.");
}

// As abas chamam isto depois de criar/alterar algo, para os contadores não ficarem
// defasados em relação à lista que acabou de mudar.
provide("turmaRecarregarResumo", carregarResumo);

onMounted(carregarResumo);
watch(departamentoId, carregarResumo);
</script>

<template>
  <div class="page-container">
    <PageHeader
      :titulo="turma ? turma.nome : 'Turma'"
      :voltarPara="voltar.para"
      :voltarLabel="voltar.rotulo"
      modo="completo"
    >
      <template v-if="turma && !turma.ativo" #acoes>
        <Tag value="Inativa" severity="danger" data-testid="turma-situacao" />
      </template>
    </PageHeader>

    <InlineMessage :texto="erro" tipo="erro" />

    <!-- Revisão de usabilidade (13/12/2026), PT2: o resumo da turma (CSU17, FA1) numa
         linha, no lugar de quatro cartões de um número só. No celular, a linha da equipe
         vem primeiro e os contadores ficam só com alunos e aulas. Decisão do autor de
         15/12/2026: sem contador de atribuições, a linha da equipe já mostra a equipe
         (resumo do CSU17: alunos ativos, aulas Em aberto, matérias e equipe). -->
    <div class="turma-info">
      <p class="turma-contadores" data-testid="turma-resumo">
        <span>
          <strong data-testid="turma-total-alunos">{{ carregandoResumo ? "…" : totalAlunosAtivos }}</strong>
          {{ textoAlunos }}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <strong data-testid="turma-total-aulas-abertas">{{ carregandoResumo ? "…" : totalAulasEmAberto }}</strong>
          {{ textoAulas }}
        </span>
        <span class="turma-contador-desktop" aria-hidden="true">·</span>
        <span class="turma-contador-desktop" data-testid="turma-total-materias">
          {{ carregandoResumo ? "…" : textoMaterias }}
        </span>
      </p>

      <p class="turma-equipe" data-testid="turma-equipe">
        <template v-if="professores.length > 0">
          <strong>{{ professores.length > 1 ? "Professores:" : "Professor(a):" }}</strong>
          {{ professores.join(", ") }}
        </template>
        <span v-else><strong>Professor(a):</strong> não definido</span>
        <template v-if="auxiliares.length > 0">
          · <strong>{{ auxiliares.length > 1 ? "Auxiliares:" : "Auxiliar:" }}</strong>
          {{ auxiliares.join(", ") }}
        </template>
      </p>
    </div>

    <Tabs :value="abaAtual" scrollable @update:value="irParaAba">
      <TabList>
        <Tab
          v-for="aba in abas"
          :key="aba.valor"
          :value="aba.valor"
          :data-testid="`turma-aba-${aba.valor}`"
        >
          {{ aba.rotulo }}
        </Tab>
      </TabList>
    </Tabs>

    <RouterView />
  </div>
</template>

<style scoped>
.turma-info {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 20px;
  row-gap: 4px;
}

.turma-contadores,
.turma-equipe {
  margin: 0;
  font-size: 15px;
  line-height: 1.5;
  color: var(--ipb-cinza, #4d4d4d);
}

.turma-contadores {
  display: flex;
  flex-wrap: wrap;
  gap: 0 6px;
}

.turma-contadores strong {
  color: #222;
}

:deep(.p-tablist-tab-list) {
  background: transparent;
}

:deep(.p-tab) {
  padding: 10px 14px;
  font-weight: 600;
  white-space: nowrap;
}

@media (max-width: 768px) {
  .turma-info {
    flex-direction: column;
  }

  .turma-equipe {
    order: -1;
  }

  /* No celular ficam os dois contadores que orientam a ação (alunos e aulas). */
  .turma-contador-desktop {
    display: none;
  }

  /* As quatro abas da gestão cabem em 328 px úteis sem o ícone e com 10 px de lado. */
  :deep(.p-tab) {
    min-height: 44px;
    padding: 10px;
  }
}
</style>
