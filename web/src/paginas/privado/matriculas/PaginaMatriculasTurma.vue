<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref } from "vue";
import { usarFiltrosNaUrl, campoOpcao } from "../../../aplicacao/composables/usarFiltrosNaUrl";
import { useRoute } from "vue-router";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import FieldError from "../../../components/ui/FieldError.vue";
import LegendaObrigatorio from "../../../components/ui/LegendaObrigatorio.vue";
import CartaoItem from "../../../components/ui/CartaoItem.vue";
import MenuAcoes from "../../../components/ui/MenuAcoes.vue";
// Corretiva da 7.3 (CSU14, RNF 34.3): o Professor consulta o histórico de presenças do
// aluno a partir da aba Alunos, pelo mesmo diálogo de Pessoas. Ajuste B2: aqui o
// histórico é o da turma (o diálogo recebe a turma da rota).
import DialogHistoricoPresencas from "../../../components/pessoas/DialogHistoricoPresencas.vue";

import { useAsync } from "../../../aplicacao/composables/useAsync";
import { usarFormularioDialogo } from "../../../aplicacao/composables/usarFormularioDialogo";
import { usarTelaCompacta } from "../../../aplicacao/composables/usarTelaCompacta";
import { usarMostrarMais } from "../../../aplicacao/composables/usarMostrarMais";

import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Dropdown from "primevue/dropdown";
import Calendar from "primevue/calendar";
import InputText from "primevue/inputtext";
import Tag from "primevue/tag";
import type { MenuItem } from "primevue/menuitem";

import { useConfirm } from "primevue/useconfirm";

import { toastSuccess } from "../../../aplicacao/servicos/notificacoes";

import { obterDepartamento } from "../../../aplicacao/servicos/departamentosServico";
import {
  listarPessoasDisponiveisDaTurma,
  listarAlunosDaTurma,
  matricular,
  removerMatricula,
  corrigirDataEntrada,
} from "../../../aplicacao/servicos/matriculasServico";
import { listarAulasPorDepartamento } from "../../../aplicacao/servicos/aulasServico";
import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";
import {
  DATA_ENTRADA_MINIMA,
  aulasEmAbertoIncluidas,
  diaIso,
  textoAulasIncluidas,
} from "../../../aplicacao/dominio/dataEntrada";
import { listarParentescosDaPessoa } from "../../../aplicacao/servicos/parentescosServico";

import type {
  DepartamentoVM,
  PessoaVM,
  AlunoDaClasseVM,
  ParentescoVM,
} from "../../../aplicacao/modelos/dtos";

const route = useRoute();
const confirm = useConfirm();

// Etapa 6.4-C (RF20 / RF27–RF28): abaixo de 768 px a lista vira cartões — um por
// aluno, com "Responsáveis" como ação principal e "Inativar matrícula" no ⋮, dez por
// vez; no desktop a tabela continua igual.
const compacta = usarTelaCompacta();

// RF27 / RNF 27.4: informar a data de entrada ao matricular e corrigi-la depois é só da
// gestão (Admin, Pastor, Superintendente); o Professor matricula com a data do registro.
const autenticacao = usarAutenticacaoStore();
const ehGestao = computed(() => autenticacao.isAdministrativo);
const hoje = new Date();

// Dentro da Página da Turma (RF20), avisa o cabeçalho para atualizar o contador de
// alunos ativos depois de matricular ou inativar.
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

// Campos com FieldError no diálogo: um erro da API fora deles vai para o aviso do topo.
const CAMPOS_DO_DIALOGO = ["PessoaId", "Observacao", "DataEntrada"];
const avisoDoDialogo = aviso(CAMPOS_DO_DIALOGO);

const departamentoId = computed(() => Number(route.params.departamentoId));

const turma = ref<DepartamentoVM | null>(null);
const alunos = ref<AlunoDaClasseVM[]>([]);
const pessoas = ref<PessoaVM[]>([]);

// Entrega G: filtro no padrão das outras abas, só no cliente — busca por nome e
// situação da matrícula (Ativas por padrão; Inativas; Todas).
type FiltroMatricula = "ativas" | "inativas" | "todas";
const OPCOES_FILTRO_MATRICULA: { label: string; value: FiltroMatricula }[] = [
  { label: "Matrículas ativas", value: "ativas" },
  { label: "Matrículas inativas", value: "inativas" },
  { label: "Todas as matrículas", value: "todas" },
];
const busca = ref("");
const filtroMatricula = ref<FiltroMatricula>("ativas");

// Quarto grupo: a situação da matrícula fica na URL (?situacao=); a busca por nome não.
usarFiltrosNaUrl({
  situacao: campoOpcao(filtroMatricula, { ativas: "ativas", inativas: "inativas", todas: "todas" }, "ativas"),
});

const alunosFiltrados = computed(() => {
  const termo = busca.value.trim().toLowerCase();
  return alunos.value.filter((a) => {
    if (filtroMatricula.value === "ativas" && !a.matriculaAtiva) return false;
    if (filtroMatricula.value === "inativas" && a.matriculaAtiva) return false;
    return !termo || a.nome.toLowerCase().includes(termo);
  });
});

const alunosOrdenados = computed(() =>
  [...alunosFiltrados.value].sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR"),
  ),
);

const mensagemListaVazia = computed(() =>
  alunos.value.length === 0
    ? "Nenhum aluno matriculado nesta turma."
    : "Nenhum aluno encontrado para os filtros aplicados.",
);
const {
  visiveis: alunosVisiveis,
  restantes: alunosRestantes,
  rotulo: alunosRotulo,
  mostrarMais,
} = usarMostrarMais(alunosOrdenados, 10);

// Ações secundárias do aluno, no ⋮ do cartão e da linha da tabela (revisão de
// usabilidade de 13/12/2026: antes eram quatro botões só com ícone no computador). O
// histórico vale também para matrícula inativa (as presenças ficam preservadas, RF29);
// inativar, só para a ativa, por último e em vermelho. O verbo da tela é o do RF29
// ("Inativar matrícula"): a rota continua DELETE, que só registra a data de saída.
// Testes manuais das telas 6 e 7 (16/12/2026): na matrícula inativa sobra só o histórico, que
// vira botão direto com o rótulo curto "Histórico" (o leitor de tela ouve "Histórico de
// presenças"). Com o rótulo inteiro, a tabela rolava para o lado a 1366 px (15/12/2026).
function itensAcoes(aluno: AlunoDaClasseVM): MenuItem[] {
  return [
    {
      label: "Histórico de presenças",
      rotuloCurto: "Histórico",
      icon: "pi pi-calendar",
      testid: "aluno-historico",
      command: () => abrirHistorico(aluno),
    },
    {
      label: "Corrigir data de entrada",
      icon: "pi pi-calendar-plus",
      visible: ehGestao.value && aluno.matriculaAtiva,
      command: () => abrirCorrecao(aluno),
    },
    { separator: true, visible: aluno.matriculaAtiva },
    {
      label: "Inativar matrícula",
      icon: "pi pi-user-minus",
      class: "menu-item-perigo",
      visible: aluno.matriculaAtiva,
      command: () => confirmarRemover(aluno),
    },
  ];
}

// Etiqueta da pessoa só quando ela não estiver ativa (antes "Status da Pessoa: Ativo"
// em todas as linhas).
function pessoaInativa(aluno: AlunoDaClasseVM) {
  return Boolean(aluno.statusPessoa) && aluno.statusPessoa !== "Ativo";
}

// Dia da entrada e da saída, para a coluna e o cartão.
function formatarDia(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString("pt-BR");
}

// RNF 27.7: aulas da turma, para avisar quantas Em aberto passam a incluir o aluno. Só a
// gestão usa; uma falha aqui só esconde o aviso.
const aulasTurma = ref<{ data: string; situacao: string }[]>([]);

async function carregarAulasDaTurma() {
  if (!ehGestao.value) return;
  try {
    aulasTurma.value = await listarAulasPorDepartamento(departamentoId.value);
  } catch {
    aulasTurma.value = [];
  }
}

const dialogHistoricoAberto = ref(false);
const alunoHistorico = ref<AlunoDaClasseVM | null>(null);

function abrirHistorico(aluno: AlunoDaClasseVM) {
  alunoHistorico.value = aluno;
  dialogHistoricoAberto.value = true;
}

const dialogAberto = ref(false);

const form = reactive({
  pessoaId: null as number | null,
  observacao: "",
  dataEntrada: null as Date | null,
});

const aulasIncluidasNaMatricula = computed(() =>
  form.dataEntrada ? aulasEmAbertoIncluidas(aulasTurma.value, form.dataEntrada, hoje) : null,
);

limparAoFechar(dialogAberto);
limparAoAlterar(form);

const dialogResponsaveisAberto = ref(false);
const alunoSelecionado = ref<AlunoDaClasseVM | null>(null);
const responsaveisDoAluno = ref<ParentescoVM[]>([]);
const carregandoResponsaveis = ref(false);
const erroResponsaveis = ref("");

function abrirNovo() {
  clearErrors();
  limparErrosDoDialogo();
  form.pessoaId = null;
  form.observacao = "";
  form.dataEntrada = null;
  dialogAberto.value = true;
  void carregarAulasDaTurma();
}

async function carregarTudo() {
  await run(async () => {
    if (!departamentoId.value) throw new Error("Departamento inválido.");

    turma.value = await obterDepartamento(departamentoId.value);
    await recarregarListas();
  }, "Não foi possível carregar as matrículas.");
}

// Alunos da turma e pessoas disponíveis para matrícula andam juntos: matricular tira a
// pessoa das disponíveis, e inativar a matrícula a devolve para uma nova matrícula.
async function recarregarListas() {
  const [listaPessoas, listaAlunos] = await Promise.all([
    listarPessoasDisponiveisDaTurma(departamentoId.value),
    listarAlunosDaTurma(departamentoId.value),
  ]);

  pessoas.value = listaPessoas;
  alunos.value = listaAlunos;
}

function validarForm(): boolean {
  limparErrosDoDialogo();
  if (!form.pessoaId) errosLocais.PessoaId = "Selecione uma pessoa para matricular.";
  return semErrosLocais();
}

async function salvar() {
  if (!validarForm()) return;

  let matriculou = false;
  await executarNoDialogo(async () => {
    await matricular(departamentoId.value, {
      PessoaId: form.pessoaId as number,
      Observacao: form.observacao?.trim() || null,
      ...(form.dataEntrada ? { DataEntrada: diaIso(form.dataEntrada) } : {}),
    });

    toastSuccess("Aluno matriculado com sucesso.", "Matriculado");

    dialogAberto.value = false;
    matriculou = true;
  }, "Não foi possível matricular o aluno.");

  if (matriculou) await atualizarDepoisDeGravar();
}

// Depois de gravar, o diálogo já fechou: uma falha ao recarregar as listas aparece no
// aviso da página, e não no diálogo, onde ninguém a veria. A mensagem é sempre esta, para
// deixar claro que a gravação valeu, qualquer que seja a causa da falha.
const MENSAGEM_LISTA_DESATUALIZADA =
  "A operação foi gravada, mas não foi possível atualizar a lista. Use Recarregar.";

async function atualizarDepoisDeGravar() {
  clearErrors();
  try {
    await recarregarListas();
    await recarregarResumoDaTurma?.();
  } catch {
    erro.value = MENSAGEM_LISTA_DESATUALIZADA;
  }
}

// ── Corrigir data de entrada (RF27, CSU12 FA3; RNFs 27.5 a 27.7) ──
const dialogCorrecaoAberto = ref(false);
const alunoCorrecao = ref<AlunoDaClasseVM | null>(null);
const formCorrecao = reactive({ dataEntrada: null as Date | null });
const correcao = usarFormularioDialogo();
const avisoDaCorrecao = correcao.aviso(["DataEntrada"]);
correcao.limparAoFechar(dialogCorrecaoAberto);
correcao.limparAoAlterar(formCorrecao);

function abrirCorrecao(aluno: AlunoDaClasseVM) {
  correcao.limpar();
  alunoCorrecao.value = aluno;
  const atual = new Date(aluno.dataMatricula);
  formCorrecao.dataEntrada = Number.isNaN(atual.getTime())
    ? null
    : new Date(atual.getFullYear(), atual.getMonth(), atual.getDate());
  dialogCorrecaoAberto.value = true;
  void carregarAulasDaTurma();
}

const aulasIncluidasNaCorrecao = computed(() => {
  const aluno = alunoCorrecao.value;
  if (!formCorrecao.dataEntrada || !aluno) return null;
  const atual = new Date(aluno.dataMatricula);
  if (Number.isNaN(atual.getTime())) return null;
  return aulasEmAbertoIncluidas(aulasTurma.value, formCorrecao.dataEntrada, atual);
});

async function salvarCorrecao() {
  correcao.limpar();
  const aluno = alunoCorrecao.value;
  if (!formCorrecao.dataEntrada) {
    correcao.errosLocais.DataEntrada = "Informe a data de entrada.";
    return;
  }
  if (!aluno) return;
  const dataEntrada = diaIso(formCorrecao.dataEntrada);

  let corrigiu = false;
  await correcao.executar(async () => {
    await corrigirDataEntrada(departamentoId.value, aluno.matriculaId, dataEntrada);
    toastSuccess("Data de entrada corrigida.", "Corrigida");
    dialogCorrecaoAberto.value = false;
    corrigiu = true;
  }, "Não foi possível corrigir a data de entrada.");

  if (corrigiu) await atualizarDepoisDeGravar();
}

function confirmarRemover(aluno: AlunoDaClasseVM) {
  if (!aluno.matriculaAtiva) return;

  confirm.require({
    header: "Inativar matrícula",
    message: `Deseja inativar a matrícula de "${aluno.nome}" nesta turma? As presenças já registradas ficam preservadas.`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Inativar",
    rejectLabel: "Cancelar",
    accept: async () => {
      const inativou = await run(async () => {
        await removerMatricula(departamentoId.value, aluno.matriculaId);
        toastSuccess("Matrícula inativada com sucesso.", "Inativada");
        return true;
      }, "Não foi possível inativar a matrícula.");

      if (inativou) await atualizarDepoisDeGravar();
    },
  });
}

// ── Responsáveis (parentescos) ──
async function abrirResponsaveis(aluno: AlunoDaClasseVM) {
  alunoSelecionado.value = aluno;
  responsaveisDoAluno.value = [];
  erroResponsaveis.value = "";
  carregandoResponsaveis.value = true;
  dialogResponsaveisAberto.value = true;

  try {
    responsaveisDoAluno.value = await listarParentescosDaPessoa(aluno.pessoaId);
  } catch (e: any) {
    erroResponsaveis.value =
      e?.response?.data?.mensagem ||
      "Não foi possível carregar os responsáveis.";
  } finally {
    carregandoResponsaveis.value = false;
  }
}

function severityRelacionamento(tipo: string) {
  const t = (tipo || "").toLowerCase();
  if (t.includes("pai") || t.includes("mãe") || t.includes("mae"))
    return "info";
  if (t.includes("responsável") || t.includes("responsavel")) return "warn";
  return "secondary";
}

function temAlgumContato(p: ParentescoVM) {
  return Boolean(p.parenteCelular);
}

function linkTelefone(numero: string | null) {
  if (!numero) return "#";
  const limpo = numero.replace(/\D/g, "");
  return `tel:${limpo}`;
}

onMounted(carregarTudo);
</script>

<template>
  <div class="page-container">
    <PageHeader
      :titulo="turma ? `Matrículas: ${turma.nome}` : 'Matrículas'"
      subtitulo="Gerencie os alunos matriculados nesta turma"
    >
      <template #acoes>
        <Button label="Matricular" icon="pi pi-plus" data-testid="matricula-nova" @click="abrirNovo" />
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

    <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap">
      <InputText
        v-model="busca"
        placeholder="Buscar por nome do aluno..."
        aria-label="Buscar por nome do aluno"
        style="flex: 1 1 240px; min-width: 0"
        data-testid="alunos-filtro-busca"
      />
      <Dropdown
        v-model="filtroMatricula"
        :options="OPCOES_FILTRO_MATRICULA"
        optionLabel="label"
        optionValue="value"
        aria-label="Situação da matrícula"
        style="flex: 1 1 200px; min-width: 0"
        data-testid="alunos-filtro-situacao"
      />
    </div>

    <LoadingOverlay :loading="carregando" texto="Carregando matrículas...">
      <!-- Celular: cartões (Etapa 6.4-C). -->
      <div v-if="compacta" class="lista-cartoes" data-testid="alunos-cartoes">
        <CartaoItem
          v-for="aluno in alunosVisiveis"
          :key="aluno.matriculaId"
          :titulo="aluno.nome"
          data-testid="aluno-cartao"
        >
          <!-- Testes manuais das telas 4 e 5 (16/12/2026): na matrícula inativa, a data de
               saída logo abaixo da entrada. -->
          <template #meta>
            <span>Entrada em {{ formatarDia(aluno.dataMatricula) }}</span>
            <span
              v-if="!aluno.matriculaAtiva && aluno.dataSaida"
              class="aluno-saida"
              data-testid="aluno-saida"
            >Saiu em {{ formatarDia(aluno.dataSaida) }}</span>
          </template>
          <!-- Etiquetas só para o que foge do normal (matrícula ou pessoa inativa). -->
          <template v-if="!aluno.matriculaAtiva || pessoaInativa(aluno)" #chips>
            <Tag v-if="!aluno.matriculaAtiva" value="Inativa" severity="secondary" />
            <Tag v-if="pessoaInativa(aluno)" value="Pessoa inativa" severity="warn" />
          </template>
          <template #acoes>
            <Button
              label="Responsáveis"
              icon="pi pi-id-card"
              severity="secondary"
              outlined
              class="acao-principal"
              :disabled="carregando"
              data-testid="aluno-responsaveis"
              @click="abrirResponsaveis(aluno)"
            />
            <MenuAcoes
              :itens="itensAcoes(aluno)"
              rotulo="Mais ações do aluno"
              :desabilitado="carregando"
            />
          </template>
        </CartaoItem>

        <p v-if="!carregando && alunosVisiveis.length === 0" class="lista-vazia">
          {{ mensagemListaVazia }}
        </p>

        <Button
          v-if="alunosRestantes > 0"
          :label="alunosRotulo"
          severity="secondary"
          text
          class="mostrar-mais"
          data-testid="alunos-mostrar-mais"
          @click="mostrarMais"
        />
      </div>

      <!-- Computador: tabela com uma ação com rótulo e o resto no ⋮, como no cartão. -->
      <DataTable
        v-else
        :value="alunosFiltrados"
        paginator
        :alwaysShowPaginator="false"
        :rows="10"
        sortField="nome"
        :sortOrder="1"
        dataKey="matriculaId"
      >
        <template #empty>
          <div style="padding: 14px; opacity: 0.7">{{ mensagemListaVazia }}</div>
        </template>
        <Column field="nome" header="Aluno" sortable style="min-width: 280px">
          <template #body="{ data }">
            <span class="aluno-nome">
              {{ data.nome }}
              <Tag v-if="pessoaInativa(data)" value="Pessoa inativa" severity="warn" />
            </span>
          </template>
        </Column>
        <Column field="dataMatricula" header="Entrada" sortable style="width: 120px">
          <template #body="{ data }">
            <span data-testid="aluno-entrada">{{ formatarDia(data.dataMatricula) }}</span>
          </template>
        </Column>

        <Column
          v-if="filtroMatricula !== 'ativas'"
          header="Situação da matrícula"
          style="width: 190px"
        >
          <!-- Testes manuais das telas 4 e 5 (16/12/2026): a etiqueta e, abaixo, em letra
               menor, a data de saída da matrícula inativa, sem coluna nova. -->
          <template #body="{ data }">
            <div class="aluno-situacao">
              <Tag
                :value="data.matriculaAtiva ? 'Ativa' : 'Inativa'"
                :severity="data.matriculaAtiva ? 'success' : 'secondary'"
              />
              <span
                v-if="!data.matriculaAtiva && data.dataSaida"
                class="aluno-saida"
                data-testid="aluno-saida"
              >Saiu em {{ formatarDia(data.dataSaida) }}</span>
            </div>
          </template>
        </Column>

        <Column header="Ações" style="width: 320px">
          <template #body="{ data }">
            <div class="acoes-aluno">
              <Button
                label="Responsáveis"
                icon="pi pi-id-card"
                severity="secondary"
                outlined
                size="small"
                :disabled="carregando"
                data-testid="aluno-responsaveis"
                @click="abrirResponsaveis(data)"
              />
              <MenuAcoes
                pequeno
                :itens="itensAcoes(data)"
                :rotulo="`Mais ações de ${data.nome}`"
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
      header="Matricular aluno"
      class="dialogo-m"
    >
      <div class="page-container">
        <InlineMessage
          :texto="avisoDoDialogo"
          tipo="erro"
          data-testid="matricula-dialogo-erro"
        />
        <LegendaObrigatorio />

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label id="matricula-pessoa-rotulo" for="matricula-pessoa">Pessoa *</label>
          <Dropdown
            v-model="form.pessoaId"
            :options="pessoas"
            optionLabel="nome"
            optionValue="id"
            filter
            placeholder="Selecione uma pessoa"
            labelId="matricula-pessoa"
            ariaLabelledby="matricula-pessoa-rotulo"
          />
          <FieldError
            data-testid="matricula-pessoa-erro"
            :texto="erroDoCampo('PessoaId', 'pessoaId')"
          />
        </div>

        <div v-if="ehGestao" style="display: flex; flex-direction: column; gap: 6px">
          <label for="matricula-data-entrada">Data de entrada</label>
          <Calendar
            v-model="form.dataEntrada"
            inputId="matricula-data-entrada"
            dateFormat="dd/mm/yy"
            showIcon
            showButtonBar
            :maxDate="hoje"
            :minDate="DATA_ENTRADA_MINIMA"
            placeholder="Sem data, vale a de hoje"
            data-testid="matricula-data-entrada"
          />
          <small
            v-if="aulasIncluidasNaMatricula !== null"
            class="texto-ajuda"
            data-testid="matricula-aulas-incluidas"
          >{{ textoAulasIncluidas(aulasIncluidasNaMatricula) }}</small>
          <FieldError :texto="erroDoCampo('DataEntrada', 'dataEntrada')" />
        </div>

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label for="matricula-observacao">Observação</label>
          <InputText
            id="matricula-observacao"
            v-model="form.observacao"
            placeholder="Ex.: veio da turma de Jovens"
            maxlength="500"
          />
          <FieldError :texto="erroDoCampo('Observacao', 'observacao')" />
        </div>
      </div>

      <template #footer>
        <Button
          label="Cancelar"
          severity="secondary"
          :disabled="salvando"
          data-testid="matricula-dialogo-cancelar"
          @click="dialogAberto = false"
        />
        <Button
          label="Matricular"
          icon="pi pi-check"
          :loading="salvando"
          data-testid="matricula-dialogo-salvar"
          @click="salvar"
        />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="dialogCorrecaoAberto"
      modal
      :closable="!correcao.salvando.value"
      :dismissableMask="false"
      header="Corrigir data de entrada"
      class="dialogo-p"
    >
      <div class="page-container">
        <InlineMessage
          :texto="avisoDaCorrecao"
          tipo="erro"
          data-testid="correcao-entrada-erro"
        />
        <p v-if="alunoCorrecao" style="margin: 0">
          {{ alunoCorrecao.nome }}: entrada atual em {{ formatarDia(alunoCorrecao.dataMatricula) }}.
        </p>
        <div style="display: flex; flex-direction: column; gap: 6px">
          <label for="correcao-data-entrada">Nova data de entrada</label>
          <Calendar
            v-model="formCorrecao.dataEntrada"
            inputId="correcao-data-entrada"
            dateFormat="dd/mm/yy"
            showIcon
            :maxDate="hoje"
            :minDate="DATA_ENTRADA_MINIMA"
            data-testid="correcao-data-entrada"
          />
          <small
            v-if="aulasIncluidasNaCorrecao !== null"
            class="texto-ajuda"
            data-testid="correcao-aulas-incluidas"
          >{{ textoAulasIncluidas(aulasIncluidasNaCorrecao) }}</small>
          <FieldError
            data-testid="correcao-data-entrada-erro"
            :texto="correcao.erroDoCampo('DataEntrada', 'dataEntrada')"
          />
        </div>
      </div>

      <template #footer>
        <Button
          label="Cancelar"
          severity="secondary"
          :disabled="correcao.salvando.value"
          @click="dialogCorrecaoAberto = false"
        />
        <Button
          label="Corrigir"
          icon="pi pi-check"
          :loading="correcao.salvando.value"
          data-testid="correcao-entrada-salvar"
          @click="salvarCorrecao"
        />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="dialogResponsaveisAberto"
      modal
      :closable="true"
      :dismissableMask="true"
      :header="
        alunoSelecionado
          ? `Responsáveis de ${alunoSelecionado.nome}`
          : 'Responsáveis'
      "
      class="dialogo-m"
    >
      <InlineMessage :texto="erroResponsaveis" tipo="erro" />

      <LoadingOverlay
        :loading="carregandoResponsaveis"
        texto="Carregando responsáveis..."
      >
        <div
          v-if="
            !carregandoResponsaveis &&
            !erroResponsaveis &&
            responsaveisDoAluno.length === 0
          "
          style="padding: 12px 0; opacity: 0.75"
        >
          Esta pessoa não possui responsáveis cadastrados. Para vincular um
          responsável, acesse o cadastro de pessoas.
        </div>

        <div
          v-if="responsaveisDoAluno.length > 0"
          style="display: flex; flex-direction: column; gap: 10px"
        >
          <div
            v-for="r in responsaveisDoAluno"
            :key="r.id"
            style="
              display: flex;
              flex-direction: column;
              gap: 6px;
              padding: 12px;
              border: 1px solid var(--ipb-cinza-borda, #e2e2e2);
              border-radius: 8px;
            "
          >
            <div
              style="
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
              "
            >
              <strong style="font-size: 15px">{{ r.parenteNome }}</strong>
              <span style="display: inline-flex; gap: 6px; flex-wrap: wrap">
                <Tag
                  :value="r.tipoRelacionamento"
                  :severity="severityRelacionamento(r.tipoRelacionamento)"
                />
                <!-- RNF 12.3: grau inverso registrado no cadastro do parente. -->
                <Tag
                  v-if="r.derivado"
                  value="derivado"
                  severity="secondary"
                  data-testid="tag-derivado"
                />
              </span>
            </div>

            <div
              v-if="temAlgumContato(r)"
              style="display: flex; gap: 12px; flex-wrap: wrap; font-size: 14px"
            >
              <a
                v-if="r.parenteCelular"
                :href="linkTelefone(r.parenteCelular)"
                style="
                  display: inline-flex;
                  align-items: center;
                  gap: 6px;
                  text-decoration: none;
                "
              >
                <i class="pi pi-mobile"></i>
                {{ r.parenteCelular }}
              </a>
            </div>

            <div v-else style="opacity: 0.65; font-size: 13px">
              <i class="pi pi-info-circle"></i>
              Sem celular cadastrado.
            </div>
          </div>
        </div>
      </LoadingOverlay>

      <template #footer>
        <Button
          label="Fechar"
          severity="secondary"
          @click="dialogResponsaveisAberto = false"
        />
      </template>
    </Dialog>

    <DialogHistoricoPresencas
      v-model:visible="dialogHistoricoAberto"
      :pessoa-id="alunoHistorico?.pessoaId ?? null"
      :nome="alunoHistorico?.nome ?? ''"
      :departamento-id="departamentoId"
    />
  </div>
</template>

<style scoped>
.aluno-nome {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.aluno-situacao {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.aluno-saida {
  color: var(--p-text-muted-color);
  font-size: 0.85rem;
}

/* No cartão, "Saiu em" desce para a linha de baixo da entrada. */
.cartao-item-meta .aluno-saida {
  display: block;
}

.acoes-aluno {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: nowrap;
}

/* Os botões da linha não encolhem: com a ação única como botão direto (ajuste de
   14/12/2026), o "Editar" chegava a virar "Edi". */
.acoes-aluno > * {
  flex-shrink: 0;
}

/* RNF 27.7: aviso de quantas aulas Em aberto passam a incluir o aluno. */
.texto-ajuda {
  color: var(--p-text-muted-color);
  font-size: 0.85rem;
  line-height: 1.4;
}
</style>
