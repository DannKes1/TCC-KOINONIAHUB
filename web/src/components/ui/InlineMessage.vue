<script setup lang="ts">
import { computed } from "vue";

type Severidade = "erro" | "aviso" | "info" | "sucesso";

const props = defineProps<{
  texto?: string;
  tipo?: Severidade;
}>();

// Computado (Etapa 6.4-B): a mesma instância pode alternar entre erro e aviso
// quando a tela mostra uma mensagem por vez. Revisão de usabilidade (13/12/2026): cada
// tipo tem ícone (a cor não fica sozinha), a informação é cinza (o azul parecia link), o
// erro é anunciado ao leitor de tela e a linha tem no máximo 75 caracteres.
const cor = computed(() => {
  switch (props.tipo) {
    case "sucesso":
      return "#0f6a3a";
    case "aviso":
      return "#8a5b00";
    case "info":
      return "#374151";
    default:
      return "#b00020";
  }
});

const icone = computed(() => {
  switch (props.tipo) {
    case "sucesso":
      return "pi pi-check-circle";
    case "aviso":
      return "pi pi-exclamation-triangle";
    case "info":
      return "pi pi-info-circle";
    default:
      return "pi pi-times-circle";
  }
});

const papel = computed(() => (!props.tipo || props.tipo === "erro" ? "alert" : "status"));
</script>

<template>
  <div v-if="texto" class="inline-message" :role="papel" :style="{ color: cor }">
    <i :class="icone" aria-hidden="true"></i>
    <span>{{ texto }}</span>
  </div>
</template>

<style scoped>
.inline-message {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  max-width: 75ch;
  font-size: 0.9rem;
  line-height: 1.45;
}

.inline-message .pi {
  flex: none;
  margin-top: 0.2em;
  font-size: 0.95rem;
}
</style>
