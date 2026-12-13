<script setup lang="ts">
import { computed } from "vue";

import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import PainelAluno from "../../components/painel/PainelAluno.vue";
import PainelGestao from "../../components/painel/PainelGestao.vue";
import PainelProfessor from "../../components/painel/PainelProfessor.vue";

// RF3: o perfil define o painel. Gestão (Grupo 6a), Professor (Grupo 6b) e usuário comum
// (Grupo 6c) têm componente próprio, que carrega os próprios dados.
const autenticacao = usarAutenticacaoStore();

const perfilLower = computed(() => (autenticacao.perfil || "").trim().toLowerCase());

const isAdministrativo = computed(() => ["admin", "pastor", "superintendente"].includes(perfilLower.value));

const isProfessor = computed(() => perfilLower.value === "professor");
</script>

<template>
  <div class="page-container">
    <!-- RF3 / CSU04 (Grupo 6a): visão de gestão numa única leitura. -->
    <PainelGestao v-if="isAdministrativo" />

    <!-- RF3 / CSU04 (Grupo 6b): chamadas, alunos para procurar e turmas do Professor. -->
    <PainelProfessor v-else-if="isProfessor" />

    <!-- RF3 / CSU04 (Grupo 6c): frequência do aluno em cada turma, só os próprios registros. -->
    <PainelAluno v-else />
  </div>
</template>
