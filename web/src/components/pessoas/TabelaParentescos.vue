<script setup lang="ts">
import { computed, ref, watch } from "vue";

import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Button from "primevue/button";
import Tag from "primevue/tag";

import type { ParentescoVM } from "../../aplicacao/modelos/dtos";
import { usarTelaCompacta } from "../../aplicacao/composables/usarTelaCompacta";

// RF12 / RNF 12.3 (CSU13 passo 2 e FA1): a mesma tabela do diálogo de Parentescos.
// A linha derivada (grau inverso de um vínculo registrado no cadastro do parente)
// recebe a tag "derivado" e não tem o botão de remover: a remoção é feita no
// cadastro de origem. No lugar do botão há um ⓘ que mostra e esconde a explicação
// como texto dentro da própria linha — sem tooltip nem Popover (nada montado fora
// da tabela, que sobreviveria ao fechamento do diálogo) e funcionando no toque.
const props = defineProps<{
  itens: ParentescoVM[];
  carregando?: boolean;
}>();

const emit = defineEmits<{
  (e: "remover", item: ParentescoVM): void;
}>();

const possuiDerivados = computed(() => props.itens.some((i) => i.derivado));

// Revisão de usabilidade (13/12/2026), R2-PA2: no celular, uma linha por vínculo (nome,
// relacionamento e "Remover" de 44 px) no lugar da tabela de três colunas em 306 px.
const compacta = usarTelaCompacta();

// Id da linha derivada com a explicação aberta (uma por vez). Fecha quando a lista
// é recarregada, para não ficar apontando para uma linha que já não existe.
const explicacaoAbertaId = ref<number | null>(null);
watch(
  () => props.itens,
  () => {
    explicacaoAbertaId.value = null;
  },
);

function explicacaoAberta(item: ParentescoVM) {
  return explicacaoAbertaId.value === item.id;
}

function alternarExplicacao(item: ParentescoVM) {
  explicacaoAbertaId.value = explicacaoAberta(item) ? null : item.id;
}

function explicacaoDerivado(item: ParentescoVM) {
  return `Vínculo registrado no cadastro de ${item.parenteNome}. Para removê-lo, abra os parentescos dessa pessoa.`;
}
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 8px">
    <ul v-if="compacta" class="lista-parentescos" data-testid="lista-parentescos">
      <li v-for="item in itens" :key="item.id" class="lista-parentescos-item">
        <div class="lista-parentescos-texto" :data-testid="`parentesco-${item.id}`">
          <strong>{{ item.parenteNome }}</strong>
          <span class="lista-parentescos-relacao">
            {{ item.tipoRelacionamento }}
            <Tag v-if="item.derivado" value="derivado" severity="secondary" data-testid="tag-derivado" />
          </span>
          <small
            v-if="item.derivado && explicacaoAberta(item)"
            :id="`explicacao-derivado-${item.id}`"
            style="opacity: 0.8; line-height: 1.35"
            data-testid="explicacao-derivado"
          >
            {{ explicacaoDerivado(item) }}
          </small>
        </div>
        <Button
          v-if="!item.derivado"
          label="Remover"
          severity="danger"
          outlined
          class="lista-parentescos-acao"
          :disabled="carregando"
          data-testid="parentesco-remover"
          @click="emit('remover', item)"
        />
        <Button
          v-else
          type="button"
          icon="pi pi-info-circle"
          severity="secondary"
          text
          rounded
          class="lista-parentescos-acao"
          :aria-label="`Por que este vínculo não pode ser removido aqui: ${item.parenteNome}`"
          :aria-expanded="explicacaoAberta(item) ? 'true' : 'false'"
          :aria-controls="`explicacao-derivado-${item.id}`"
          data-testid="parentesco-info-derivado"
          @click="alternarExplicacao(item)"
        />
      </li>
      <li v-if="itens.length === 0" class="lista-parentescos-vazia">Nenhum parentesco cadastrado.</li>
    </ul>

    <DataTable v-else :value="itens" dataKey="id" class="tabela-parentescos">
      <template #empty>
        <div style="padding: 14px; opacity: 0.7">Nenhum parentesco cadastrado.</div>
      </template>
      <Column field="parenteNome" header="Parente" />
      <Column header="Relacionamento">
        <template #body="{ data }">
          <div
            style="display: flex; flex-direction: column; gap: 4px"
            :data-testid="`parentesco-${data.id}`"
          >
            <span style="display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap">
              {{ data.tipoRelacionamento }}
              <Tag
                v-if="data.derivado"
                value="derivado"
                severity="secondary"
                data-testid="tag-derivado"
              />
            </span>
            <small
              v-if="data.derivado && explicacaoAberta(data)"
              :id="`explicacao-derivado-${data.id}`"
              style="opacity: 0.8; line-height: 1.35"
              data-testid="explicacao-derivado"
            >
              {{ explicacaoDerivado(data) }}
            </small>
          </div>
        </template>
      </Column>

      <Column header="Ações" headerClass="tabela-parentescos-acoes" bodyClass="tabela-parentescos-acoes">
        <template #body="{ data }">
          <Button
            v-if="!data.derivado"
            label="Remover"
            severity="danger"
            outlined
            size="small"
            :disabled="carregando"
            data-testid="parentesco-remover"
            @click="emit('remover', data)"
          />
          <Button
            v-else
            type="button"
            icon="pi pi-info-circle"
            severity="secondary"
            text
            rounded
            style="min-width: 40px; min-height: 40px"
            :aria-label="`Por que este vínculo não pode ser removido aqui: ${data.parenteNome}`"
            :aria-expanded="explicacaoAberta(data) ? 'true' : 'false'"
            :aria-controls="`explicacao-derivado-${data.id}`"
            data-testid="parentesco-info-derivado"
            @click="alternarExplicacao(data)"
          />
        </template>
      </Column>
    </DataTable>

    <small
      v-if="possuiDerivados"
      style="opacity: 0.75"
      data-testid="nota-derivados"
    >
      Vínculos marcados como <strong>derivado</strong> foram registrados no cadastro
      do parente e só podem ser removidos por lá.
    </small>
  </div>
</template>

<style scoped>
.tabela-parentescos :deep(.tabela-parentescos-acoes) {
  width: 120px;
}

.lista-parentescos {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.lista-parentescos-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--ipb-cinza-borda, #e2e2e2);
}

.lista-parentescos-texto {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.lista-parentescos-relacao {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  color: var(--ipb-cinza, #4d4d4d);
}

.lista-parentescos-acao {
  flex: 0 0 auto;
  min-height: 44px;
  min-width: 44px;
}

.lista-parentescos-vazia {
  padding: 14px;
  opacity: 0.7;
}

/* Corretiva G5: a 360 px a coluna Ações ficava cortada na borda do diálogo de
   Parentescos (a tabela rolava para o lado). Abaixo de 576 px as células ficam mais
   estreitas, o cabeçalho quebra e a coluna Ações tem só a largura do botão. */
@media (max-width: 575.98px) {
  .tabela-parentescos :deep(.p-datatable-thead > tr > th),
  .tabela-parentescos :deep(.p-datatable-tbody > tr > td) {
    padding: 10px 8px;
    overflow-wrap: anywhere;
  }

  .tabela-parentescos :deep(.tabela-parentescos-acoes) {
    width: auto;
  }
}
</style>
