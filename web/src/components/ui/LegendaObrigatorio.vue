<script setup lang="ts">
// Revisão de usabilidade (13/12/2026), decisão G: o obrigatório é marcado com asterisco no
// rótulo e esta legenda no topo do formulário (antes havia asterisco sem legenda,
// "(opcional)" e nada, conforme o diálogo).
</script>

<template>
  <p class="legenda-obrigatorio" data-testid="legenda-obrigatorio">Campos com * são obrigatórios.</p>
</template>

<style scoped>
.legenda-obrigatorio {
  margin: 0;
  font-size: 13px;
  color: var(--ipb-cinza, #4d4d4d);
}
</style>
