<script setup lang="ts">
import { computed } from "vue";
import DataTable from "primevue/datatable";
import Column from "primevue/column";

import type { AulaResumidaVM } from "../../aplicacao/modelos/dtos";
import { usarTelaCompacta } from "../../aplicacao/composables/usarTelaCompacta";

// Aulas apresentadas à parte nos relatórios (RNFs 35.5, 37.5, 38.4; RF36; CSU07):
// por padrão as pendentes de fechamento (Em aberto com data já ocorrida); com
// `tipo="nao-realizadas"`, as aulas Não realizadas do resumo do dia.
const props = withDefaults(
  defineProps<{
    aulas: AulaResumidaVM[];
    tipo?: "pendentes" | "nao-realizadas";
    mostrarTurma?: boolean;
    // Revisão de usabilidade (13/12/2026), decisão B: na tela do aluno, "chamada" no lugar
    // de "consolidar" e "fechamento". A versão da gestão não muda.
    publico?: "gestao" | "aluno";
  }>(),
  { tipo: "pendentes", mostrarTurma: false, publico: "gestao" },
);

const titulo = computed(() => {
  if (props.tipo === "nao-realizadas") return `Aulas Não realizadas (${props.aulas.length})`;
  return props.publico === "aluno"
    ? `Chamadas ainda abertas (${props.aulas.length})`
    : `Pendentes de fechamento (${props.aulas.length})`;
});

const descricao = computed(() => {
  if (props.tipo === "nao-realizadas") return "Encerradas sem registro de presença. Não entram nos totais.";
  return props.publico === "aluno"
    ? "Estas aulas ainda não contam na sua frequência."
    : "Aulas em aberto com data já ocorrida: não entram nos cálculos até serem consolidadas ou marcadas como Não realizadas.";
});

const cor = computed(() => (props.tipo === "nao-realizadas" ? "#6b7280" : "#8a5b00"));
const fundo = computed(() => (props.tipo === "nao-realizadas" ? "#f3f4f6" : "#fff4e5"));

// Etapa 6.4-B: no celular a tabela vira uma lista simples (uma aula por linha).
const compacta = usarTelaCompacta();

function formatarData(valor?: string | null) {
  if (!valor) return "-";
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString("pt-BR");
}
</script>

<template>
  <div
    v-if="aulas.length > 0"
    class="lista-aulas-pendentes"
    data-testid="lista-aulas-pendentes"
    :style="{
      border: `1px solid ${cor}33`,
      borderLeft: `4px solid ${cor}`,
      background: fundo,
      borderRadius: '12px',
      padding: '12px 14px',
    }"
  >
    <div style="display: flex; flex-direction: column; gap: 2px; margin-bottom: 8px">
      <strong :style="{ color: cor }">{{ titulo }}</strong>
      <span style="font-size: 0.85rem; color: #4d4d4d">{{ descricao }}</span>
    </div>

    <ul v-if="compacta" class="lista-pendentes-compacta">
      <li v-for="a in aulas" :key="a.id">
        <strong>{{ formatarData(a.data) }}</strong>
        <template v-if="mostrarTurma"> · {{ a.departamento }}</template>
        · {{ a.materia }}
        <span class="lista-pendentes-professor">{{ a.professor }}</span>
      </li>
    </ul>

    <DataTable v-else :value="aulas" dataKey="id" size="small" responsiveLayout="scroll">
      <Column header="Data" style="width: 120px">
        <template #body="{ data }">{{ formatarData(data.data) }}</template>
      </Column>
      <Column v-if="mostrarTurma" field="departamento" header="Turma" />
      <Column field="materia" header="Matéria" />
      <Column field="professor" header="Professor" />
    </DataTable>
  </div>
</template>

<style scoped>
.lista-pendentes-compacta {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13.5px;
  color: #222;
}

.lista-pendentes-compacta li {
  padding: 6px 0;
  border-top: 1px solid rgba(0, 0, 0, 0.06);
}

.lista-pendentes-professor {
  display: block;
  font-size: 12.5px;
  color: var(--ipb-cinza-claro, #7a7a7a);
}
</style>
