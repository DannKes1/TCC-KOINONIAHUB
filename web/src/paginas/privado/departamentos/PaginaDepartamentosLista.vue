<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { usarFiltrosNaUrl, campoOpcao } from "../../../aplicacao/composables/usarFiltrosNaUrl";
import { useRouter } from "vue-router";

import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";

import type { DepartamentoVM } from "../../../aplicacao/modelos/dtos";
import {
  listarDepartamentos,
  criarDepartamento,
  atualizarDepartamento,
} from "../../../aplicacao/servicos/departamentosServico";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import FieldError from "../../../components/ui/FieldError.vue";
import LegendaObrigatorio from "../../../components/ui/LegendaObrigatorio.vue";
import CartaoItem from "../../../components/ui/CartaoItem.vue";
import MenuAcoes from "../../../components/ui/MenuAcoes.vue";
import { usarTelaCompacta } from "../../../aplicacao/composables/usarTelaCompacta";

import { useAsync } from "../../../aplicacao/composables/useAsync";
import { usarFormularioDialogo } from "../../../aplicacao/composables/usarFormularioDialogo";

import { toastSuccess } from "../../../aplicacao/servicos/notificacoes";


import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import type { MenuItem } from "primevue/menuitem";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";

import { useConfirm } from "primevue/useconfirm";

const autenticacao = usarAutenticacaoStore();
const router = useRouter();
const confirm = useConfirm();

const { carregando, erro, run, clearErrors } = useAsync();

// Corretiva G5: erro do salvar dentro do diálogo, validação local no campo e limpeza ao
// fechar ou alterar ficam no composable (antes o bloco se repetia em cada página).
const {
  salvando, executar: executarNoDialogo, errosLocais, limpar: limparErrosDoDialogo,
  erroDoCampo, aviso, semErrosLocais, limparAoFechar, limparAoAlterar,
} = usarFormularioDialogo();

// Campos com FieldError no diálogo: um erro da API fora deles vai para o aviso.
const CAMPOS_DO_DIALOGO = ["Nome", "Tipo", "Ativo"];
const avisoDoDialogo = aviso(CAMPOS_DO_DIALOGO);

const podeGerenciarTurma = computed(() => {
  const perfil = (autenticacao.perfil || "").trim().toLowerCase();
  return (
    perfil === "admin" || perfil === "pastor" || perfil === "superintendente"
  );
});

const compacta = usarTelaCompacta();

const departamentos = ref<DepartamentoVM[]>([]);
const dialogAberto = ref(false);
const editandoId = ref<number | null>(null);
const tituloDialogo = computed(() => (editandoId.value === null ? "Nova turma" : "Editar turma"));

const filtroStatus = ref<"ativas" | "inativas" | "todas">("ativas");
const busca = ref("");

// Quarto grupo: a situação fica na URL (?situacao=); a busca por nome não.
usarFiltrosNaUrl({
  situacao: campoOpcao(filtroStatus, { ativas: "ativas", inativas: "inativas", todas: "todas" }, "ativas"),
});

const departamentosFiltrados = computed(() => {
  const termo = busca.value.trim().toLowerCase();

  // Os cartões do celular saem na mesma ordem da tabela (por nome).
  return departamentos.value.filter((d) => {
    const bateStatus =
      filtroStatus.value === "todas" ||
      (filtroStatus.value === "ativas" ? d.ativo : !d.ativo);

    const bateBusca = !termo || d.nome.toLowerCase().includes(termo);

    return bateStatus && bateBusca;
  }).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
});

const formulario = reactive({
  nome: "",
  tipo: "EBD",
  ativo: true,
});

limparAoFechar(dialogAberto);
limparAoAlterar(formulario);

// Revisão de usabilidade (13/12/2026, TE1) e testes manuais de 14/12/2026: Alunos, Matérias,
// Aulas e Atribuições saíram do ⋮ (levavam à mesma Página da Turma do "Abrir turma"). Fica
// Editar e Inativar (ou Ativar), este por último e em vermelho, no ⋮ no computador e no
// celular (decisão do autor de 14/12/2026). Sem gestão, a linha fica só com "Abrir turma".
function itensDaTurma(dep: DepartamentoVM): MenuItem[] {
  return [
    {
      label: "Editar",
      icon: "pi pi-pencil",
      visible: podeGerenciarTurma.value,
      testid: "turma-editar",
      command: () => abrirEdicao(dep),
    },
    {
      label: dep.ativo ? "Inativar turma" : "Ativar turma",
      icon: dep.ativo ? "pi pi-ban" : "pi pi-check",
      class: dep.ativo ? "menu-item-perigo" : undefined,
      visible: podeGerenciarTurma.value,
      testid: "turma-alternar-ativo",
      command: () => confirmarAlternarAtivo(dep),
    },
  ];
}

function abrirTurma(dep: DepartamentoVM) {
  void router.push(`/departamentos/${dep.id}`);
}

function limparFormulario() {
  formulario.nome = "";
  formulario.tipo = "EBD";
  formulario.ativo = true;
  editandoId.value = null;
}

function abrirNovo() {
  clearErrors();
  limparErrosDoDialogo();
  limparFormulario();
  dialogAberto.value = true;
}

function abrirEdicao(dep: DepartamentoVM) {
  clearErrors();
  limparErrosDoDialogo();
  editandoId.value = dep.id;
  formulario.nome = dep.nome ?? "";
  formulario.tipo = dep.tipo ?? "EBD";
  formulario.ativo = Boolean(dep.ativo);
  dialogAberto.value = true;
}

async function carregarLista() {
  await run(async () => {
    departamentos.value = await listarDepartamentos();
  }, "Não foi possível carregar as turmas.");
}

function validarFormulario(): boolean {
  limparErrosDoDialogo();
  if (!formulario.nome.trim()) {
    errosLocais.Nome = "Informe o nome da turma.";
  }
  return semErrosLocais();
}

// Testes manuais das telas 8 a 11 (16/12/2026): a situação fica num lugar só, a ação
// "Inativar turma" ou "Ativar turma" do ⋮. O diálogo não tem a caixa "Ativa": a turma nova
// nasce ativa, e o Editar mantém a situação que a turma já tinha.
async function salvar() {
  if (!validarFormulario()) return;

  const payload = {
    Nome: formulario.nome.trim(),
    Tipo: (formulario.tipo || "EBD").trim(),
    Ativo: Boolean(formulario.ativo),
  };

  await executarNoDialogo(async () => {
    if (editandoId.value === null) {
      await criarDepartamento(payload);
      toastSuccess("Turma criada com sucesso.", "Criado");
    } else {
      await atualizarDepartamento(editandoId.value, payload);
      toastSuccess("Turma atualizada com sucesso.", "Salvo");
    }

    dialogAberto.value = false;
    await carregarLista();
  }, "Não foi possível salvar a turma.");
}

function confirmarAlternarAtivo(dep: DepartamentoVM) {
  const novoAtivo = !dep.ativo;

  confirm.require({
    header: novoAtivo ? "Ativar turma" : "Inativar turma",
    message: novoAtivo
      ? `Deseja ativar a turma "${dep.nome}"?`
      : `Deseja inativar a turma "${dep.nome}"?`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: novoAtivo ? "Ativar" : "Inativar",
    rejectLabel: "Cancelar",
    accept: async () => {
      await run(
        async () => {
          await atualizarDepartamento(dep.id, {
            Nome: dep.nome,
            Tipo: dep.tipo ?? "EBD",
            Ativo: novoAtivo,
          });

          toastSuccess(
            novoAtivo ? "Turma ativada." : "Turma inativada.",
            "Concluído",
          );
          await carregarLista();
        },
        novoAtivo
          ? "Não foi possível ativar a turma."
          : "Não foi possível inativar a turma.",
      );
    },
  });
}

onMounted(carregarLista);
</script>

<template>
  <div class="page-container">
    <PageHeader titulo="Turmas EBD">
      <template #acoes>
        <Button
          v-if="podeGerenciarTurma"
          data-testid="turma-nova"
          label="Nova turma"
          icon="pi pi-plus"
          @click="abrirNovo"
        />
        <Button
          label="Recarregar"
          icon="pi pi-refresh"
          severity="secondary"
          :loading="carregando"
          @click="carregarLista"
        />
      </template>
    </PageHeader>

    <InlineMessage :texto="erro" tipo="erro" />

    <div class="filtros-turmas">
      <!-- Ajuste D5: mesmo tamanho e cor dos rótulos de filtro das outras telas. -->
      <span>Mostrar:</span>
      <SelectButton
        v-model="filtroStatus"
        :options="[
          { label: 'Ativas', value: 'ativas' },
          { label: 'Inativas', value: 'inativas' },
          { label: 'Todas', value: 'todas' },
        ]"
        optionLabel="label"
        optionValue="value"
        :allowEmpty="false"
      />

      <InputText
        v-model="busca"
        class="filtros-turmas-busca"
        placeholder="Buscar turma pelo nome"
        aria-label="Buscar turma pelo nome"
      />
    </div>

    <LoadingOverlay :loading="carregando" texto="Carregando turmas...">
      <!-- Celular: cartões, com "Abrir turma" como botão principal (CSU17 FA1). -->
      <div v-if="compacta" class="lista-cartoes" data-testid="turmas-cartoes">
        <CartaoItem
          v-for="dep in departamentosFiltrados"
          :key="dep.id"
          :titulo="dep.nome"
          data-testid="turma-cartao"
        >
          <template v-if="!dep.ativo" #chips>
            <Tag value="Inativa" severity="danger" />
          </template>
          <template #acoes>
            <Button
              label="Abrir turma"
              icon="pi pi-arrow-right"
              class="acao-principal"
              data-testid="turma-abrir"
              @click="abrirTurma(dep)"
            />
            <MenuAcoes
              :itens="itensDaTurma(dep)"
              :rotulo="`Mais ações da turma ${dep.nome}`"
              :desabilitado="carregando"
            />
          </template>
        </CartaoItem>

        <p v-if="!carregando && departamentosFiltrados.length === 0" class="lista-vazia">
          Nenhuma turma encontrada para os filtros aplicados.
        </p>
      </div>

      <!-- Computador: tabela. -->
      <DataTable
        v-else
        :value="departamentosFiltrados"
        paginator
        :alwaysShowPaginator="false"
        :rows="10"
        sortField="nome"
        :sortOrder="1"
        dataKey="id"
      >
        <Column field="nome" header="Turma" sortable>
          <template #body="{ data }">
            <RouterLink
              :to="`/departamentos/${data.id}`"
              class="turma-nome-link"
              data-testid="turma-nome-link"
            >
              {{ data.nome }}
            </RouterLink>
          </template>
        </Column>

        <Column header="Situação" style="width: 130px">
          <template #body="{ data }">
            <Tag
              :severity="data.ativo ? 'success' : 'danger'"
              :value="data.ativo ? 'Ativa' : 'Inativa'"
            />
          </template>
        </Column>

        <Column header="Ações" style="width: 220px">
          <template #body="{ data }">
            <div class="acoes-turma">
              <Button
                label="Abrir turma"
                icon="pi pi-arrow-right"
                size="small"
                data-testid="turma-abrir"
                @click="abrirTurma(data)"
              />
              <MenuAcoes
                pequeno
                :itens="itensDaTurma(data)"
                :rotulo="`Mais ações da turma ${data.nome}`"
                :desabilitado="carregando"
              />
            </div>
          </template>
        </Column>
        <template #empty>
          <div style="padding: 14px; opacity: 0.7">
            Nenhuma turma encontrada para os filtros aplicados.
          </div>
        </template>
      </DataTable>
    </LoadingOverlay>

    <Dialog
      v-model:visible="dialogAberto"
      modal
      :closable="!salvando"
      :dismissableMask="false"
      :header="tituloDialogo"
      class="dialogo-p"
    >
      <div style="display: flex; flex-direction: column; gap: 10px">
        <InlineMessage
          :texto="avisoDoDialogo"
          tipo="erro"
          data-testid="turma-dialogo-erro"
        />
        <!-- Testes manuais (16/12/2026): asterisco no obrigatório e a legenda, como nos outros
             diálogos. -->
        <LegendaObrigatorio />

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label for="departamento-nome">Nome *</label>
          <InputText
            id="departamento-nome"
            v-model="formulario.nome"
            placeholder="Ex.: Adolescentes, Jovens, Adultos"
            maxlength="100"
          />
          <FieldError
            data-testid="turma-nome-erro"
            :texto="erroDoCampo('Nome', 'nome')"
          />
        </div>

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label for="departamento-tipo">Tipo</label>
          <InputText
            id="departamento-tipo"
            v-model="formulario.tipo"
            placeholder="Ex.: EBD"
            maxlength="50"
          />
          <FieldError :texto="erroDoCampo('Tipo', 'tipo')" />
          <small style="opacity: 0.7">Se deixar vazio, o tipo será EBD.</small>
        </div>
      </div>

      <template #footer>
        <Button
          label="Cancelar"
          severity="secondary"
          :disabled="salvando"
          data-testid="turma-dialogo-cancelar"
          @click="dialogAberto = false"
        />
        <Button
          :label="editandoId === null ? 'Criar' : 'Salvar'"
          icon="pi pi-check"
          :loading="salvando"
          data-testid="turma-dialogo-salvar"
          @click="salvar"
        />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.filtros-turmas {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.filtros-turmas-busca {
  min-width: 260px;
  margin-left: auto;
}

.acoes-turma {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: nowrap;
}

/* Os botões da linha não encolhem: com a ação única como botão direto (ajuste de
   14/12/2026), o "Editar" chegava a virar "Edi". */
.acoes-turma > * {
  flex-shrink: 0;
}

.turma-nome-link {
  color: var(--ipb-verde, #234f32);
  font-weight: 600;
  text-decoration: none;
}

.turma-nome-link:hover,
.turma-nome-link:focus-visible {
  text-decoration: underline;
}

/* TE3: no celular a busca ocupa a largura toda, abaixo do filtro. */
@media (max-width: 768px) {
  .filtros-turmas-busca {
    min-width: 0;
    width: 100%;
    margin-left: 0;
  }
}
</style>
