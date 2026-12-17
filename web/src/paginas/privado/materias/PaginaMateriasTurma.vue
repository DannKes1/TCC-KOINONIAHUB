<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref } from "vue";
import { useRoute } from "vue-router";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import FieldError from "../../../components/ui/FieldError.vue";
import LegendaObrigatorio from "../../../components/ui/LegendaObrigatorio.vue";
import CartaoItem from "../../../components/ui/CartaoItem.vue";
import MenuAcoes from "../../../components/ui/MenuAcoes.vue";

import { useAsync } from "../../../aplicacao/composables/useAsync";
import { usarFormularioDialogo } from "../../../aplicacao/composables/usarFormularioDialogo";
import { usarTelaCompacta } from "../../../aplicacao/composables/usarTelaCompacta";
import { usarMostrarMais } from "../../../aplicacao/composables/usarMostrarMais";

import { toastSuccess } from "../../../aplicacao/servicos/notificacoes";


import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import InputNumber from "primevue/inputnumber";
import Tag from "primevue/tag";
import type { MenuItem } from "primevue/menuitem";

import { useConfirm } from "primevue/useconfirm";

import { obterDepartamento } from "../../../aplicacao/servicos/departamentosServico";
import {
  listarMaterias,
  criarMateria,
  atualizarMateria,
} from "../../../aplicacao/servicos/materiasServico";

import type {
  DepartamentoVM,
  MateriaVM,
} from "../../../aplicacao/modelos/dtos";

const route = useRoute();
const confirm = useConfirm();

// Etapa 6.4-C (RF20 / RF24–RF26): abaixo de 768 px a lista vira cartões — um por
// matéria, com "Editar" como ação principal e Ativar/Inativar no ⋮, dez por vez;
// no desktop a tabela continua igual.
const compacta = usarTelaCompacta();

// Dentro da Página da Turma (RF20), avisa o cabeçalho para atualizar o contador de
// matérias depois de criar, editar ou ativar/inativar.
const recarregarResumoDaTurma = inject<(() => Promise<void>) | null>(
  "turmaRecarregarResumo",
  null,
);

const { carregando, erro, run, clearErrors } = useAsync();

// Corretiva G5: erro do salvar dentro do diálogo, validação local no campo e limpeza ao
// fechar ou alterar ficam no composable (antes o bloco se repetia em cada página).
const {
  salvando, executar: executarNoDialogo, errosLocais, limpar: limparErrosDoDialogo,
  erroDoCampo, aviso, semErrosLocais, limparAoFechar, limparAoAlterar,
} = usarFormularioDialogo();

// Campos com FieldError no diálogo: um erro da API fora deles (ex.: DepartamentoId, que
// vem da rota) vai para o aviso do topo.
const CAMPOS_DO_DIALOGO = ["Nome", "OrdemExibicao", "Ativo"];
const avisoDoDialogo = aviso(CAMPOS_DO_DIALOGO);

const departamentoId = computed(() => Number(route.params.departamentoId));

const turma = ref<DepartamentoVM | null>(null);
const materias = ref<MateriaVM[]>([]);

// Mesma ordem da tabela: ordem de exibição e, em empate, nome.
const materiasOrdenadas = computed(() =>
  [...materias.value].sort(
    (a, b) =>
      (a.ordemExibicao ?? 0) - (b.ordemExibicao ?? 0) ||
      a.nome.localeCompare(b.nome, "pt-BR"),
  ),
);
const {
  visiveis: materiasVisiveis,
  restantes: materiasRestantes,
  rotulo: materiasRotulo,
  mostrarMais,
} = usarMostrarMais(materiasOrdenadas, 10);

function itensAcoes(m: MateriaVM): MenuItem[] {
  return [
    {
      label: m.ativo ? "Inativar matéria" : "Ativar matéria",
      icon: m.ativo ? "pi pi-ban" : "pi pi-check",
      class: m.ativo ? "menu-item-perigo" : undefined,
      testid: "materia-alternar-ativo",
      command: () => confirmarAlternarAtivo(m),
    },
  ];
}

const dialogAberto = ref(false);
const editandoId = ref<number | null>(null);

const form = reactive({
  nome: "",
  ordemExibicao: null as number | null,
  ativo: true,
});

limparAoFechar(dialogAberto);
limparAoAlterar(form);

function limparForm() {
  form.nome = "";
  form.ordemExibicao = null;
  form.ativo = true;
  editandoId.value = null;
}

function abrirNovo() {
  clearErrors();
  limparErrosDoDialogo();
  limparForm();
  dialogAberto.value = true;
}

function abrirEdicao(m: MateriaVM) {
  clearErrors();
  limparErrosDoDialogo();
  editandoId.value = m.id;
  form.nome = m.nome ?? "";
  form.ordemExibicao = m.ordemExibicao ?? null;
  form.ativo = Boolean(m.ativo);
  dialogAberto.value = true;
}

async function carregarTudo() {
  await run(async () => {
    if (!departamentoId.value) throw new Error("Departamento inválido.");

    turma.value = await obterDepartamento(departamentoId.value);
    materias.value = await listarMaterias(departamentoId.value);
  }, "Não foi possível carregar as matérias.");
}

function validarFormulario(): boolean {
  limparErrosDoDialogo();
  if (!form.nome.trim()) errosLocais.Nome = "Informe o nome da matéria.";
  return semErrosLocais();
}

// Testes manuais das telas 8 a 11 (16/12/2026): a situação fica num lugar só, a ação
// "Inativar matéria" do ⋮ ou o botão "Ativar matéria". O diálogo não tem a caixa "Ativa": a
// matéria nova nasce ativa, e o Editar mantém a situação que a matéria já tinha.
async function salvar() {
  if (!validarFormulario()) return;

  const payload = {
    Nome: form.nome.trim(),
    Descricao: null,
    ImagemUrl: null,

    OrdemExibicao: form.ordemExibicao ?? 0,
    Ativo: Boolean(form.ativo),
    DepartamentoId: departamentoId.value,
  };

  await executarNoDialogo(async () => {
    if (editandoId.value === null) {
      await criarMateria(payload as any);
      toastSuccess("Matéria criada com sucesso.", "Criado");
    } else {
      await atualizarMateria(editandoId.value, payload as any);
      toastSuccess("Matéria atualizada com sucesso.", "Salvo");
    }

    dialogAberto.value = false;
    materias.value = await listarMaterias(departamentoId.value);
    await recarregarResumoDaTurma?.();
  }, "Não foi possível salvar a matéria.");
}

function confirmarAlternarAtivo(m: MateriaVM) {
  const novoAtivo = !m.ativo;

  confirm.require({
    header: novoAtivo ? "Ativar matéria" : "Inativar matéria",
    message: novoAtivo
      ? `Deseja ativar "${m.nome}"?`
      : `Deseja inativar "${m.nome}"?`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: novoAtivo ? "Ativar" : "Inativar",
    rejectLabel: "Cancelar",
    accept: async () => {
      await run(
        async () => {
          await atualizarMateria(m.id, {
            Nome: m.nome,
            Descricao: null,
            ImagemUrl: null,
            OrdemExibicao: m.ordemExibicao ?? null,
            Ativo: novoAtivo,
            DepartamentoId: departamentoId.value,
          } as any);

          toastSuccess(
            novoAtivo ? "Matéria ativada." : "Matéria inativada.",
            "Concluído",
          );
          materias.value = await listarMaterias(departamentoId.value);
          await recarregarResumoDaTurma?.();
        },
        novoAtivo
          ? "Não foi possível ativar a matéria."
          : "Não foi possível inativar a matéria.",
      );
    },
  });
}

onMounted(carregarTudo);
</script>

<template>
  <div class="page-container">
    <PageHeader
      :titulo="turma ? `Matérias: ${turma.nome}` : 'Matérias'"
      subtitulo="Cadastre e organize as matérias desta turma"
    >
      <template #acoes>
        <Button label="Nova matéria" icon="pi pi-plus" data-testid="materia-nova" @click="abrirNovo" />
        <Button
          label="Recarregar"
          icon="pi pi-refresh"
          severity="secondary"
          :loading="carregando"
          @click="carregarTudo"
        />
      </template>
    </PageHeader>

    <InlineMessage :texto="erro" tipo="erro" />

    <LoadingOverlay :loading="carregando" texto="Carregando matérias...">
      <!-- Celular: cartões (Etapa 6.4-C). -->
      <div v-if="compacta" class="lista-cartoes" data-testid="materias-cartoes">
        <CartaoItem
          v-for="m in materiasVisiveis"
          :key="m.id"
          :titulo="m.nome"
          data-testid="materia-cartao"
        >
          <!-- Revisão de usabilidade (13/12/2026): etiqueta só na matéria inativa. A
               ordem de exibição fica no formulário (a lista já vem nela). -->
          <template v-if="!m.ativo" #chips>
            <Tag value="Inativa" severity="secondary" />
          </template>
          <template #acoes>
            <Button
              label="Editar"
              icon="pi pi-pencil"
              severity="secondary"
              outlined
              class="acao-principal"
              :disabled="carregando"
              data-testid="materia-editar"
              @click="abrirEdicao(m)"
            />
            <MenuAcoes
              :itens="itensAcoes(m)"
              rotulo="Mais ações da matéria"
              :desabilitado="carregando"
            />
          </template>
        </CartaoItem>

        <p v-if="!carregando && materiasVisiveis.length === 0" class="lista-vazia">
          Nenhuma matéria cadastrada nesta turma.
        </p>

        <Button
          v-if="materiasRestantes > 0"
          :label="materiasRotulo"
          severity="secondary"
          text
          class="mostrar-mais"
          data-testid="materias-mostrar-mais"
          @click="mostrarMais"
        />
      </div>

      <!-- Computador: a ordem como primeira coluna, "Editar" com rótulo e Inativar no ⋮,
           como no cartão. -->
      <DataTable
        v-else
        :value="materias"
        paginator
        :alwaysShowPaginator="false"
        :rows="10"
        sortField="ordemExibicao"
        :sortOrder="1"
        dataKey="id"
      >
        <Column field="ordemExibicao" header="Ordem" style="width: 72px" sortable />
        <Column field="nome" header="Matéria" sortable>
          <template #body="{ data }">
            <span class="materia-nome">
              {{ data.nome }}
              <Tag v-if="!data.ativo" value="Inativa" severity="secondary" />
            </span>
          </template>
        </Column>

        <Column header="Ações" style="width: 260px">
          <template #body="{ data }">
            <div class="acoes-materia">
              <Button
                label="Editar"
                icon="pi pi-pencil"
                severity="secondary"
                outlined
                size="small"
                :disabled="carregando"
                data-testid="materia-editar"
                @click="abrirEdicao(data)"
              />
              <MenuAcoes
                pequeno
                :itens="itensAcoes(data)"
                :rotulo="`Mais ações da matéria ${data.nome}`"
                :desabilitado="carregando"
              />
            </div>
          </template>
        </Column>
      </DataTable>
    </LoadingOverlay>

    <Dialog
      v-model:visible="dialogAberto"
      modal
      :closable="!salvando"
      :dismissableMask="false"
      :header="editandoId === null ? 'Nova matéria' : 'Editar matéria'"
      class="dialogo-p"
    >
      <!-- Revisão de usabilidade (13/12/2026), R2-MA1: título com o verbo, "Salvar" também
           ao criar, a posição explicada e a caixa Ativa só na edição (a matéria nova nasce
           ativa). -->
      <div class="page-container">
        <InlineMessage
          :texto="avisoDoDialogo"
          tipo="erro"
          data-testid="materia-dialogo-erro"
        />
        <LegendaObrigatorio />

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label for="materia-nome">Nome *</label>
          <InputText
            id="materia-nome"
            v-model="form.nome"
            placeholder="Ex.: Antigo Testamento, Doutrina"
            maxlength="200"
          />
          <FieldError
            data-testid="materia-nome-erro"
            :texto="erroDoCampo('Nome', 'nome')"
          />
        </div>

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label for="materia-ordem-exibicao">Posição na lista</label>
          <InputNumber
            v-model="form.ordemExibicao"
            placeholder="Ex.: 1"
            inputId="materia-ordem-exibicao"
          />
          <small class="materia-dica" data-testid="materia-ordem-dica">1 aparece primeiro.</small>
          <FieldError :texto="erroDoCampo('OrdemExibicao', 'ordemExibicao')" />
        </div>
      </div>

      <template #footer>
        <Button
          label="Cancelar"
          severity="secondary"
          :disabled="salvando"
          data-testid="materia-dialogo-cancelar"
          @click="dialogAberto = false"
        />
        <Button
          label="Salvar"
          icon="pi pi-check"
          :loading="salvando"
          data-testid="materia-dialogo-salvar"
          @click="salvar"
        />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.materia-nome {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.materia-dica {
  font-size: 12.5px;
  color: var(--ipb-cinza, #4d4d4d);
}

.acoes-materia {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: nowrap;
}

/* Os botões da linha não encolhem: com a ação única como botão direto (ajuste de
   14/12/2026), o "Editar" chegava a virar "Edi". */
.acoes-materia > * {
  flex-shrink: 0;
}
</style>
