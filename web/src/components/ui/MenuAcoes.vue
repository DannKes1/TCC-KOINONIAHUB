<script setup lang="ts">
import { computed, ref } from "vue";

import Button from "primevue/button";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Tooltip from "primevue/tooltip";

// Etapa 6.4 — botão ⋮ com as ações secundárias de um item (aula, matrícula…), no
// mesmo Menu popup do PrimeVue que Turmas EBD já usa. Itens com `visible: false`
// são filtrados aqui para o botão sumir quando não sobra nada.
// Ajuste de 14/12/2026, regra para todas as telas: o ⋮ só existe com duas ou mais ações.
// Com uma ação comum só, ela vira um botão direto, com o rótulo e o ícone do item. O item
// pode trazer `testid` para o botão. Decisão do autor de 15/12/2026: ação de perigo
// (`menu-item-perigo`) nunca vira botão direto, fica no ⋮ mesmo sendo a única.
// Decisão do autor de 16/12/2026: a exceção é do item, não da tela. `sempreNoMenu: true` mantém
// a ação no ⋮ mesmo sozinha (hoje só "Reabrir aula"), e `rotuloCurto` é o texto do botão
// direto quando o rótulo inteiro não cabe na linha (o leitor de tela ouve o rótulo inteiro, que
// começa pelo texto visível).
const props = defineProps<{
  itens: MenuItem[];
  rotulo?: string;
  desabilitado?: boolean;
  // Botão pequeno, para as linhas das tabelas (como o "Editar" ao lado).
  pequeno?: boolean;
}>();

const vTooltip = Tooltip;

const menu = ref<InstanceType<typeof Menu> | null>(null);

// Dica "Mais ações" ao passar o mouse no ⋮ (decisão do autor de 15/12/2026). Só onde há
// mouse: no toque ela apareceria junto com o menu.
const comMouse =
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  Boolean(window.matchMedia("(hover: hover)")?.matches);

const itensVisiveis = computed(() =>
  props.itens.filter((item) =>
    typeof item.visible === "function" ? item.visible() : item.visible !== false,
  ),
);

const acoes = computed(() => itensVisiveis.value.filter((item) => !item.separator));

function dePerigo(item: MenuItem): boolean {
  return String(item.class ?? "").includes("menu-item-perigo");
}

function ficaNoMenu(item: MenuItem): boolean {
  return dePerigo(item) || item.sempreNoMenu === true;
}

const acaoUnica = computed<MenuItem | null>(() =>
  acoes.value.length === 1 && !ficaNoMenu(acoes.value[0]!) ? acoes.value[0]! : null,
);

// Com rótulo curto, o nome acessível continua o rótulo inteiro.
const rotuloDoBotao = computed(() => String(acaoUnica.value?.rotuloCurto ?? acaoUnica.value?.label ?? ""));
const nomeAcessivel = computed(() =>
  acaoUnica.value?.rotuloCurto ? String(acaoUnica.value.label ?? "") : undefined,
);

function alternar(evento: Event) {
  menu.value?.toggle(evento);
}

function executarUnica(evento: Event) {
  const item = acaoUnica.value;
  item?.command?.({ originalEvent: evento, item });
}
</script>

<template>
  <Button
    v-if="acaoUnica"
    type="button"
    :label="rotuloDoBotao"
    :aria-label="nomeAcessivel"
    :icon="acaoUnica.icon"
    severity="secondary"
    outlined
    :size="pequeno ? 'small' : undefined"
    class="menu-acoes-unica"
    :disabled="desabilitado || Boolean(acaoUnica.disabled)"
    :data-testid="acaoUnica.testid ?? 'menu-acao-unica'"
    @click="executarUnica"
  />
  <template v-else-if="acoes.length > 0">
    <Button
      v-tooltip.top="{ value: 'Mais ações', disabled: !comMouse }"
      type="button"
      icon="pi pi-ellipsis-v"
      severity="secondary"
      outlined
      class="menu-acoes-botao"
      :aria-label="rotulo ?? 'Mais ações'"
      aria-haspopup="true"
      :disabled="desabilitado"
      data-testid="menu-acoes"
      @click="alternar"
    />
    <Menu ref="menu" :model="itensVisiveis" :popup="true" />
  </template>
</template>

<style scoped>
.menu-acoes-botao {
  flex: 0 0 auto;
  min-width: 44px;
}

.menu-acoes-unica {
  flex: 0 0 auto;
}
</style>
