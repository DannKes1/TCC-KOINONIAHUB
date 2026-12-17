<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { usarFiltrosNaUrl, campoOpcao } from "../../../aplicacao/composables/usarFiltrosNaUrl";
import { useRoute } from "vue-router";

import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import FieldError from "../../../components/ui/FieldError.vue";
import LegendaObrigatorio from "../../../components/ui/LegendaObrigatorio.vue";

import { useAsync } from "../../../aplicacao/composables/useAsync";
import { usarFormularioDialogo } from "../../../aplicacao/composables/usarFormularioDialogo";

import { confirmarAsync, toastSuccess } from "../../../aplicacao/servicos/notificacoes";


// RNF 21.5 (7.1): tag "Sem conta" / "Conta com perfil Usuário — não acessa a turma"
// ao lado da pessoa, só na coluna Pessoa desta tela (decisão do autor). Abaixo de
// 768 px usa o texto curto, para a tag caber em duas linhas.
import { avisoConta } from "../../../aplicacao/dominio/atribuicoes";
import { usarTelaCompacta } from "../../../aplicacao/composables/usarTelaCompacta";
import CartaoItem from "../../../components/ui/CartaoItem.vue";
import MenuAcoes from "../../../components/ui/MenuAcoes.vue";
import type { MenuItem } from "primevue/menuitem";

import { obterDepartamento } from "../../../aplicacao/servicos/departamentosServico";
import { listarPessoas } from "../../../aplicacao/servicos/pessoasServico";
import {
  listarAtribuicoesPorDepartamento,
  obterAtribuicao,
  criarAtribuicao,
  atualizarAtribuicao,
  encerrarAtribuicao,
} from "../../../aplicacao/servicos/atribuicoesServico";

import type {
  DepartamentoVM,
  PessoaVM,
  AtribuicaoVM,
} from "../../../aplicacao/modelos/dtos";

import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Dropdown from "primevue/dropdown";
import InputText from "primevue/inputtext";
import Calendar from "primevue/calendar";
import Tag from "primevue/tag";

import { useConfirm } from "primevue/useconfirm";

const autenticacao = usarAutenticacaoStore();
const route = useRoute();
const confirm = useConfirm();

const { carregando, erro, run, clearErrors } = useAsync();
const compacta = usarTelaCompacta();

// Corretiva G5: erro do salvar dentro do diálogo, validação local no campo e limpeza ao
// fechar ou alterar ficam no composable (antes o bloco se repetia em cada página).
const {
  salvando, executar: executarNoDialogo, errosLocais, limpar: limparErrosDoDialogo,
  erroDoCampo, aviso, semErrosLocais, limparAoFechar, limparAoAlterar,
} = usarFormularioDialogo();

// Campos com FieldError em cada diálogo: um erro da API fora deles (ex.: DepartamentoId,
// que vem da rota) vai para o aviso do topo.
const CAMPOS_CRIACAO = ["PessoaId", "Funcao", "DataInicio", "Ativo"];
const CAMPOS_EDICAO = ["Funcao", "Ativo", "DataFim"];
const avisoCriacao = aviso(CAMPOS_CRIACAO);
const avisoEdicao = aviso(CAMPOS_EDICAO);

const podeGerenciarAtribuicao = computed(() => {
  const perfil = (autenticacao.perfil || "").trim().toLowerCase();
  return (
    perfil === "admin" || perfil === "pastor" || perfil === "superintendente"
  );
});

const departamentoId = Number(route.params.departamentoId ?? 0);

const departamento = ref<DepartamentoVM | null>(null);
const pessoas = ref<PessoaVM[]>([]);
const atribuicoes = ref<AtribuicaoVM[]>([]);

const dialogCriacaoAberto = ref(false);
const dialogEdicaoAberto = ref(false);

const editandoId = ref<number | null>(null);

const filtroFuncao = ref<string | null>(null);
// Entrega G: a lista abre com as atribuições ativas (parâmetro da API); "Todas" é
// escolha explícita.
const FILTRO_ATIVO_PADRAO = "true";
const filtroAtivo = ref<string | null>(FILTRO_ATIVO_PADRAO);
const busca = ref("");

/** Busca local pelo nome da pessoa (função e situação são filtradas pela API). Os
 * cartões do celular saem na mesma ordem da tabela (por nome). */
const atribuicoesFiltradas = computed(() => {
  const termo = busca.value.trim().toLowerCase();
  return atribuicoes.value
    .filter((a) => !termo || String(a.pessoaNome ?? "").toLowerCase().includes(termo))
    .sort((a, b) => String(a.pessoaNome ?? "").localeCompare(String(b.pessoaNome ?? ""), "pt-BR"));
});

// RF21: função em lista fechada (a API recusa outro valor com 400 em errors.Funcao).
const opcoesFuncao = [
  { label: "Professor", value: "Professor" },
  { label: "Auxiliar", value: "Auxiliar" },
];

const opcoesStatus = [
  { label: "Ativas", value: "true" },
  { label: "Inativas", value: "false" },
];

// Situação da atribuição nos diálogos (antes "Ativo" e "Inativo").
const opcoesSituacao = [
  { label: "Ativa", value: true },
  { label: "Inativa", value: false },
];

// Quarto grupo: função e situação ficam na URL (?funcao=, ?situacao=); a lista abre com os
// filtros restaurados. A busca por nome não vai para o endereço.
usarFiltrosNaUrl({
  funcao: campoOpcao<string | null>(filtroFuncao, { professor: "Professor", auxiliar: "Auxiliar" }, null),
  situacao: campoOpcao<string | null>(filtroAtivo, { ativas: "true", inativas: "false", todas: null }, FILTRO_ATIVO_PADRAO),
});

const formularioCriacao = reactive({
  pessoaId: null as number | null,
  funcao: "Professor",
  dataInicio: null as Date | null,
  ativo: true,
});

const formularioEdicao = reactive({
  funcao: "Professor",
  ativo: true,
  dataFim: null as Date | null,
});

limparAoFechar(dialogCriacaoAberto, dialogEdicaoAberto);
limparAoAlterar(formularioCriacao, formularioEdicao);

function limparCriacao() {
  formularioCriacao.pessoaId = null;
  formularioCriacao.funcao = "Professor";
  formularioCriacao.dataInicio = null;
  formularioCriacao.ativo = true;
}

function limparEdicao() {
  formularioEdicao.funcao = "Professor";
  formularioEdicao.ativo = true;
  formularioEdicao.dataFim = null;
  editandoId.value = null;
}

function abrirNovo() {
  clearErrors();
  limparErrosDoDialogo();
  limparCriacao();
  dialogCriacaoAberto.value = true;
}

function textoOuNull(valor?: string | null) {
  const texto = String(valor ?? "").trim();
  return texto || null;
}

function dataParaEnvio(data: Date | null) {
  if (!data) return null;

  const ano = data.getFullYear();
  const mes = data.getMonth();
  const dia = data.getDate();

  return new Date(Date.UTC(ano, mes, dia, 12, 0, 0)).toISOString();
}

function formatarData(valor?: string | null) {
  if (!valor) return "-";

  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "-";

  return data.toLocaleDateString("pt-BR");
}

function rotuloStatus(ativo: boolean) {
  return ativo ? "Ativa" : "Encerrada";
}

function severityStatus(ativo: boolean) {
  return ativo ? "success" : "danger";
}

function severityFuncao(funcao: string) {
  const valor = String(funcao || "").toLowerCase();

  if (valor === "professor") return "info";
  if (valor === "auxiliar") return "contrast";

  // Valor gravado antes da lista fechada (RF21): só exibido, até ser editado ou encerrado.
  return "secondary";
}

function validarCriacao(): boolean {
  limparErrosDoDialogo();
  if (!formularioCriacao.pessoaId) {
    errosLocais.PessoaId = "Selecione a pessoa para a atribuição.";
  }
  if (!formularioCriacao.funcao.trim()) {
    errosLocais.Funcao = "Informe a função da atribuição.";
  }
  return semErrosLocais();
}

function validarEdicao(): boolean {
  limparErrosDoDialogo();
  if (!formularioEdicao.funcao.trim()) {
    errosLocais.Funcao = "Informe a função da atribuição.";
  }
  return semErrosLocais();
}

const pessoasOrdenadas = computed(() => {
  return [...pessoas.value].sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR"),
  );
});

async function carregarCabecalho() {
  await run(async () => {
    const [dep, listaPessoas] = await Promise.all([
      obterDepartamento(departamentoId),
      listarPessoas(),
    ]);

    departamento.value = dep;
    pessoas.value = listaPessoas;
  }, "Não foi possível carregar os dados da turma.");
}

async function carregarAtribuicoes() {
  await run(async () => {
    atribuicoes.value = await listarAtribuicoesPorDepartamento(departamentoId, {
      funcao: textoOuNull(filtroFuncao.value),
      ativo:
        filtroAtivo.value === "true"
          ? true
          : filtroAtivo.value === "false"
            ? false
            : null,
    });
  }, "Não foi possível carregar as atribuições.");
}

async function carregarTela() {
  await carregarCabecalho();
  await carregarAtribuicoes();
}

async function abrirEdicao(item: AtribuicaoVM) {
  clearErrors();
  limparErrosDoDialogo();

  const atribuicao = await run(
    async () => await obterAtribuicao(item.id),
    "Não foi possível carregar a atribuição.",
  );

  if (!atribuicao) return;

  editandoId.value = atribuicao.id;
  edicaoOriginal.value = atribuicao;
  formularioEdicao.funcao = atribuicao.funcao || "Professor";
  formularioEdicao.ativo = Boolean(atribuicao.ativo);
  formularioEdicao.dataFim = atribuicao.dataFim
    ? new Date(atribuicao.dataFim)
    : null;

  dialogEdicaoAberto.value = true;
}

async function salvarCriacao() {
  if (!validarCriacao()) return;

  await executarNoDialogo(async () => {
    await criarAtribuicao({
      PessoaId: Number(formularioCriacao.pessoaId),
      DepartamentoId: departamentoId,
      Funcao: formularioCriacao.funcao.trim(),
      DataInicio: dataParaEnvio(formularioCriacao.dataInicio),
      Ativo: Boolean(formularioCriacao.ativo),
    });

    toastSuccess("Atribuição criada com sucesso.", "Criado");
    dialogCriacaoAberto.value = false;
    await carregarAtribuicoes();
  }, "Não foi possível criar a atribuição.");
}

// Testes manuais da Tela 3 (15/12/2026), regra dos diálogos de Editar: passar a Situação
// para Inativa numa atribuição ativa encerra a atribuição, então pede a mesma confirmação do
// "Encerrar atribuição" do ⋮. Cancelar deixa o diálogo aberto, sem gravar.
const edicaoOriginal = ref<AtribuicaoVM | null>(null);

function confirmarEncerramentoNoEditar(): Promise<boolean> {
  const original = edicaoOriginal.value;
  if (!original?.ativo || formularioEdicao.ativo) return Promise.resolve(true);
  return confirmarAsync(confirm, {
    header: "Encerrar atribuição",
    message: `Deseja encerrar a atribuição "${original.funcao}" de "${original.pessoaNome}"?`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Encerrar",
    rejectLabel: "Cancelar",
  });
}

async function salvarEdicao() {
  if (!validarEdicao()) return;

  const id = editandoId.value;
  if (!id) return;
  if (!(await confirmarEncerramentoNoEditar())) return;

  await executarNoDialogo(async () => {
    await atualizarAtribuicao(id, {
      Funcao: formularioEdicao.funcao.trim(),
      Ativo: Boolean(formularioEdicao.ativo),
      DataFim: dataParaEnvio(formularioEdicao.dataFim),
    });

    toastSuccess("Atribuição atualizada com sucesso.", "Salvo");
    dialogEdicaoAberto.value = false;
    limparEdicao();
    await carregarAtribuicoes();
  }, "Não foi possível atualizar a atribuição.");
}

function confirmarEncerramento(item: AtribuicaoVM) {
  confirm.require({
    header: "Encerrar atribuição",
    message: `Deseja encerrar a atribuição "${item.funcao}" de "${item.pessoaNome}"?`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Encerrar",
    rejectLabel: "Cancelar",
    accept: async () => {
      await run(async () => {
        await encerrarAtribuicao(item.id);
        toastSuccess("Atribuição encerrada com sucesso.", "Concluído");
        await carregarAtribuicoes();
      }, "Não foi possível encerrar a atribuição.");
    },
  });
}

// Revisão de usabilidade (13/12/2026), AT2: função e situação filtram na hora, como nas
// outras abas (antes havia "Aplicar filtros" e "Limpar" só nesta).
watch([filtroFuncao, filtroAtivo], () => {
  void carregarAtribuicoes();
});

// AT1: no ⋮ do cartão e da linha, "Encerrar atribuição" em vermelho, só na ativa.
function itensAcoes(item: AtribuicaoVM): MenuItem[] {
  return [
    {
      label: "Encerrar atribuição",
      icon: "pi pi-ban",
      testid: "atribuicao-encerrar",
      class: "menu-item-perigo",
      visible: item.ativo,
      command: () => confirmarEncerramento(item),
    },
  ];
}

function periodo(item: AtribuicaoVM) {
  const desde = `Desde ${formatarData(item.dataInicio)}`;
  return item.dataFim ? `${desde} até ${formatarData(item.dataFim)}` : desde;
}

onMounted(carregarTela);
</script>

<template>
  <div class="page-container">
    <PageHeader
      :titulo="`Atribuições - ${departamento?.nome ?? 'Turma'}`"
      subtitulo="Gestão de professores e auxiliares da turma"
    >
      <template #acoes>
        <Button
          v-if="podeGerenciarAtribuicao"
          data-testid="atribuicao-nova"
          label="Nova atribuição"
          icon="pi pi-plus"
          @click="abrirNovo"
        />
        <Button
          label="Recarregar"
          icon="pi pi-refresh"
          severity="secondary"
          :loading="carregando"
          @click="carregarTela"
        />
      </template>
    </PageHeader>

    <InlineMessage :texto="erro" tipo="erro" />

    <div class="atribuicoes-filtros">
      <div class="atribuicoes-filtro-busca">
        <label for="atribuicao-filtro-busca">Buscar</label>
        <InputText
          id="atribuicao-filtro-busca"
          v-model="busca"
          placeholder="Buscar por nome"
        />
      </div>

      <div style="display: flex; flex-direction: column; gap: 6px">
        <label id="atribuicao-filtro-funcao-rotulo" for="atribuicao-filtro-funcao">Função</label>
        <Dropdown
          v-model="filtroFuncao"
          labelId="atribuicao-filtro-funcao"
          ariaLabelledby="atribuicao-filtro-funcao-rotulo"
          :options="opcoesFuncao"
          optionLabel="label"
          optionValue="value"
          showClear
          placeholder="Todas"
        />
      </div>

      <div style="display: flex; flex-direction: column; gap: 6px">
        <label id="atribuicao-filtro-status-rotulo" for="atribuicao-filtro-status">Situação</label>
        <Dropdown
          v-model="filtroAtivo"
          labelId="atribuicao-filtro-status"
          ariaLabelledby="atribuicao-filtro-status-rotulo"
          :options="opcoesStatus"
          optionLabel="label"
          optionValue="value"
          showClear
          placeholder="Todas"
          data-testid="atribuicoes-filtro-situacao"
        />
      </div>
    </div>

    <LoadingOverlay :loading="carregando" texto="Carregando atribuições...">
      <!-- Celular: cartões (AT1). Antes a tabela deixava Início, Fim e as ações fora da tela. -->
      <div v-if="compacta" class="lista-cartoes" data-testid="atribuicoes-cartoes">
        <CartaoItem
          v-for="item in atribuicoesFiltradas"
          :key="item.id"
          :titulo="item.pessoaNome"
          data-testid="atribuicao-cartao"
        >
          <template #chips>
            <Tag :value="item.funcao" :severity="severityFuncao(item.funcao)" />
            <Tag v-if="!item.ativo" :value="rotuloStatus(item.ativo)" severity="danger" />
          </template>
          <template #meta>
            {{ periodo(item) }}
            <div v-if="avisoConta(item, compacta)" class="atribuicao-pessoa">
              <Tag
                :value="avisoConta(item, compacta)"
                severity="warn"
                icon="pi pi-exclamation-circle"
                data-testid="atribuicao-aviso-conta"
              />
            </div>
          </template>
          <template v-if="podeGerenciarAtribuicao" #acoes>
            <Button
              label="Editar"
              icon="pi pi-pencil"
              severity="secondary"
              outlined
              class="acao-principal"
              :disabled="carregando"
              data-testid="atribuicao-editar"
              @click="abrirEdicao(item)"
            />
            <MenuAcoes
              :itens="itensAcoes(item)"
              :rotulo="`Mais ações de ${item.pessoaNome}`"
              :desabilitado="carregando"
            />
          </template>
        </CartaoItem>

        <p v-if="!carregando && atribuicoesFiltradas.length === 0" class="lista-vazia">
          Nenhuma atribuição encontrada para os filtros aplicados.
        </p>
      </div>

      <DataTable
        v-else
        :value="atribuicoesFiltradas"
        paginator
        :alwaysShowPaginator="false"
        :rows="10"
        sortField="pessoaNome"
        :sortOrder="1"
        dataKey="id"
      >
        <Column field="pessoaNome" header="Pessoa" sortable style="min-width: 240px">
          <template #body="{ data }">
            <div class="atribuicao-pessoa">
              <span>{{ data.pessoaNome }}</span>
              <Tag
                v-if="avisoConta(data, compacta)"
                :value="avisoConta(data, compacta)"
                severity="warn"
                icon="pi pi-exclamation-circle"
                data-testid="atribuicao-aviso-conta"
              />
            </div>
          </template>
        </Column>

        <Column header="Função" style="width: 140px">
          <template #body="{ data }">
            <Tag :value="data.funcao" :severity="severityFuncao(data.funcao)" />
          </template>
        </Column>

        <Column header="Início" style="width: 120px">
          <template #body="{ data }">
            {{ formatarData(data.dataInicio) }}
          </template>
        </Column>

        <Column header="Fim" style="width: 120px">
          <template #body="{ data }">
            {{ formatarData(data.dataFim) }}
          </template>
        </Column>

        <Column header="Situação" style="width: 130px">
          <template #body="{ data }">
            <Tag
              :value="rotuloStatus(data.ativo)"
              :severity="severityStatus(data.ativo)"
            />
          </template>
        </Column>

        <Column
          v-if="podeGerenciarAtribuicao"
          header="Ações"
          style="width: 290px"
        >
          <template #body="{ data }">
            <div class="acoes-atribuicao">
              <Button
                label="Editar"
                icon="pi pi-pencil"
                severity="secondary"
                outlined
                size="small"
                :disabled="carregando"
                data-testid="atribuicao-editar"
                @click="abrirEdicao(data)"
              />
              <MenuAcoes
                pequeno
                :itens="itensAcoes(data)"
                :rotulo="`Mais ações de ${data.pessoaNome}`"
                :desabilitado="carregando"
              />
            </div>
          </template>
        </Column>
        <template #empty>
          <div style="padding: 14px; opacity: 0.7">
            Nenhuma atribuição encontrada para os filtros aplicados.
          </div>
        </template>
      </DataTable>
    </LoadingOverlay>

    <Dialog
      v-model:visible="dialogCriacaoAberto"
      modal
      header="Nova atribuição"
      :closable="!salvando"
      :dismissableMask="false"
      class="dialogo-m"
    >
      <div class="page-container">
        <InlineMessage
          :texto="avisoCriacao"
          tipo="erro"
          data-testid="atribuicao-criacao-erro"
        />
        <LegendaObrigatorio />

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label id="atribuicao-criacao-pessoa-rotulo" for="atribuicao-criacao-pessoa">Pessoa *</label>
          <Dropdown
            v-model="formularioCriacao.pessoaId"
            labelId="atribuicao-criacao-pessoa"
            ariaLabelledby="atribuicao-criacao-pessoa-rotulo"
            :options="pessoasOrdenadas"
            optionLabel="nome"
            optionValue="id"
            filter
            showClear
            placeholder="Selecione a pessoa"
          />
          <FieldError
            data-testid="atribuicao-criacao-pessoa-erro"
            :texto="erroDoCampo('PessoaId', 'pessoaId')"
          />
        </div>

        <div class="atribuicao-form-linha atribuicao-form-linha--tres">
          <div style="display: flex; flex-direction: column; gap: 6px">
            <label for="atribuicao-criacao-funcao">Função *</label>
            <Dropdown
              v-model="formularioCriacao.funcao"
              labelId="atribuicao-criacao-funcao"
              :options="opcoesFuncao"
              optionLabel="label"
              optionValue="value"
              placeholder="Selecione"
            />
            <FieldError :texto="erroDoCampo('Funcao', 'funcao')" />
          </div>

          <div style="display: flex; flex-direction: column; gap: 6px">
            <label for="atribuicao-criacao-data-inicio">Data de início</label>
            <Calendar
              v-model="formularioCriacao.dataInicio"
              inputId="atribuicao-criacao-data-inicio"
              dateFormat="dd/mm/yy"
              showIcon
              iconDisplay="input"
              showButtonBar
            />
            <FieldError :texto="erroDoCampo('DataInicio', 'dataInicio')" />
          </div>

          <div style="display: flex; flex-direction: column; gap: 6px">
            <label id="atribuicao-criacao-status-rotulo" for="atribuicao-criacao-status">Situação inicial</label>
            <Dropdown
              v-model="formularioCriacao.ativo"
              labelId="atribuicao-criacao-status"
              ariaLabelledby="atribuicao-criacao-status-rotulo"
              :options="opcoesSituacao"
              optionLabel="label"
              optionValue="value"
            />
            <FieldError :texto="erroDoCampo('Ativo', 'ativo')" />
          </div>
        </div>
      </div>

      <template #footer>
        <Button
          label="Cancelar"
          severity="secondary"
          :disabled="salvando"
          data-testid="atribuicao-criacao-cancelar"
          @click="dialogCriacaoAberto = false"
        />
        <Button
          label="Salvar"
          icon="pi pi-check"
          :loading="salvando"
          data-testid="atribuicao-criacao-salvar"
          @click="salvarCriacao"
        />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="dialogEdicaoAberto"
      modal
      header="Editar atribuição"
      :closable="!salvando"
      :dismissableMask="false"
      class="dialogo-m"
    >
      <div class="page-container">
        <InlineMessage
          :texto="avisoEdicao"
          tipo="erro"
          data-testid="atribuicao-edicao-erro"
        />
        <LegendaObrigatorio />

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label for="atribuicao-edicao-funcao">Função *</label>
          <Dropdown
            v-model="formularioEdicao.funcao"
            labelId="atribuicao-edicao-funcao"
            :options="opcoesFuncao"
            optionLabel="label"
            optionValue="value"
            placeholder="Selecione"
          />
          <FieldError :texto="erroDoCampo('Funcao', 'funcao')" />
        </div>

        <div class="atribuicao-form-linha atribuicao-form-linha--duas">
          <div style="display: flex; flex-direction: column; gap: 6px">
            <label id="atribuicao-edicao-status-rotulo" for="atribuicao-edicao-status">Situação</label>
            <Dropdown
              v-model="formularioEdicao.ativo"
              labelId="atribuicao-edicao-status"
              ariaLabelledby="atribuicao-edicao-status-rotulo"
              :options="opcoesSituacao"
              optionLabel="label"
              optionValue="value"
            />
            <FieldError :texto="erroDoCampo('Ativo', 'ativo')" />
          </div>

          <div style="display: flex; flex-direction: column; gap: 6px">
            <label for="atribuicao-edicao-data-fim">Data fim</label>
            <Calendar
              v-model="formularioEdicao.dataFim"
              inputId="atribuicao-edicao-data-fim"
              dateFormat="dd/mm/yy"
              showIcon
              iconDisplay="input"
              showButtonBar
            />
            <FieldError :texto="erroDoCampo('DataFim', 'dataFim')" />
          </div>
        </div>

        <InlineMessage
          texto="Ao inativar sem data fim, o sistema preenche a data fim."
          tipo="info"
        />
      </div>

      <template #footer>
        <Button
          label="Cancelar"
          severity="secondary"
          :disabled="salvando"
          data-testid="atribuicao-edicao-cancelar"
          @click="dialogEdicaoAberto = false"
        />
        <Button
          label="Salvar"
          icon="pi pi-check"
          :loading="salvando"
          data-testid="atribuicao-edicao-salvar"
          @click="salvarEdicao"
        />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
/* Filtros (Buscar · Função · Situação), aplicados na hora. Abaixo de 576 px a busca
   ocupa a linha toda e Função e Situação ficam lado a lado. */
.atribuicoes-filtros {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) 220px 180px;
  gap: 10px;
  align-items: end;
}

.atribuicoes-filtros > * {
  min-width: 0;
}

.atribuicoes-filtro-busca {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.acoes-atribuicao {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: nowrap;
}

/* Os botões da linha não encolhem: com a ação única como botão direto (ajuste de
   14/12/2026), o "Editar" chegava a virar "Edi". */
.acoes-atribuicao > * {
  flex-shrink: 0;
}

.atribuicao-form-linha {
  display: grid;
  gap: 12px;
  align-items: start;
}

.atribuicao-form-linha--tres {
  grid-template-columns: 1fr 180px 140px;
}

.atribuicao-form-linha--duas {
  grid-template-columns: 180px 1fr;
}

@media (max-width: 575.98px) {
  .atribuicoes-filtros {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  .atribuicoes-filtro-busca {
    grid-column: 1 / -1;
  }

  .atribuicao-form-linha--tres,
  .atribuicao-form-linha--duas {
    grid-template-columns: minmax(0, 1fr);
  }

  .atribuicoes-filtros > *,
  .atribuicao-form-linha > * {
    min-width: 0;
  }

  .atribuicoes-filtros :deep(.p-inputtext),
  .atribuicoes-filtros :deep(.p-select),
  .atribuicao-form-linha :deep(.p-select),
  .atribuicao-form-linha :deep(.p-datepicker),
  .atribuicao-form-linha :deep(.p-inputtext) {
    width: 100%;
  }
}

.atribuicao-pessoa {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
}

/* A tag ocupa a largura da coluna e quebra o texto em linhas inteiras (no máximo
   duas a 360 px, com o texto curto), em vez de uma palavra por linha. */
.atribuicao-pessoa :deep(.p-tag) {
  max-width: 100%;
  white-space: normal;
  text-align: left;
  line-height: 1.25;
}
</style>
