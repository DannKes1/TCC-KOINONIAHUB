<script setup lang="ts">
defineProps<{ texto?: string }>();
</script>

<template>
  <!-- A classe marca o campo com erro: o CSS global pinta a borda do campo irmão e o
       usarFormularioDialogo leva o foco ao primeiro deles (revisão de usabilidade, 13/12/2026). -->
  <small v-if="texto" class="erro-campo" style="color:#b00020; display:block; margin-top:4px;">
    {{ texto }}
  </small>
</template>
