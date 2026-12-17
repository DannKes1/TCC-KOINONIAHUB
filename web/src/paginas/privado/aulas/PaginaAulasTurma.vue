<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref } from "vue";
import { usarFiltrosNaUrl, campoOpcao } from "../../../aplicacao/composables/usarFiltrosNaUrl";
import { useRoute, useRouter } from "vue-router";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import FieldError from "../../../components/ui/FieldError.vue";
import LegendaObrigatorio from "../../../components/ui/LegendaObrigatorio.vue";
import TagSituacaoAula from "../../../components/ui/TagSituacaoAula.vue";
import CartaoItem from "../../../components/ui/CartaoItem.vue";
import MenuAcoes from "../../../components/ui/MenuAcoes.vue";

import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";
import {
  OPCOES_FILTRO_SITUACAO,
  aulaAtendeFiltro,
  type FiltroSituacaoAula,
} from "../../../aplicacao/dominio/situacaoAula";

import { useAsync } from "../../../aplicacao/composables/useAsync";
import { usarFormularioDialogo } from "../../../aplicacao/composables/usarFormularioDialogo";
import { usarTelaCompacta } from "../../../aplicacao/composables/usarTelaCompacta";
import { usarMostrarMais } from "../../../aplicacao/composables/usarMostrarMais";

import {
  toastSuccess,
  toastWarn,
} from "../../../aplicacao/servicos/notificacoes";


import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Dropdown from "primevue/dropdown";
import InputText from "primevue/inputtext";
import Textarea from "primevue/textarea";
import Calendar from "primevue/calendar";
import type { MenuItem } from "primevue/menuitem";

import { useConfirm } from "primevue/useconfirm";

import { obterDepartamento } from "../../../aplicacao/servicos/departamentosServico";
import { listarMaterias } from "../../../aplicacao/servicos/materiasServico";
import { listarAtribuicoesPorDepartamento } from "../../../aplicacao/servicos/atribuicoesServico";
import {
  listarAulasPorDepartamento,
  criarAula,
  atualizarAula,
  excluirAula,
  consolidarAula,
  marcarAulaNaoRealizada,
  reabrirAula,
  extrairAlunosSemRegistro,
} from "../../../aplicacao/servicos/aulasServico";

import type {
  AulaVM,
  DepartamentoVM,
  MateriaVM,
} from "../../../aplicacao/modelos/dtos";

const route = useRoute();
const router = useRouter();
const confirm = useConfirm();
const autenticacao = usarAutenticacaoStore();

// Etapa 6.4: abaixo de 768 px a lista vira cartões com a ação principal nomeada
// (Fazer chamada, Ver chamada ou, na aula Consolidada, Ver presenças) e
// as demais no ⋮; no desktop, a tabela de sempre com a mesma dupla botão + ⋮ na
// coluna de ações.
const compacta = usarTelaCompacta();

// Dentro da Página da Turma (RF20), avisa o cabeçalho para atualizar os contadores.
const recarregarResumoDaTurma = inject<(() => Promise<void>) | null>(
  "turmaRecarregarResumo",
  null,
);

// RNF 33.5: só o Administrador reabre uma aula fechada.
const podeReabrir = computed(() => autenticacao.isAdmin);

const { carregando, erro, run, clearErrors } = useAsync();

// Corretiva G5: erro do salvar dentro do diálogo, validação local no campo e limpeza ao
// fechar ou alterar ficam no composable (antes o bloco se repetia em cada página).
const {
  salvando, executar: executarNoDialogo, errosLocais, limpar: limparErrosDoDialogo,
  erroDoCampo, aviso, semErrosLocais, limparAoFechar, limparAoAlterar,
} = usarFormularioDialogo();

// Campos com FieldError no diálogo: um erro da API fora deles vai para o aviso do topo.
const CAMPOS_DO_DIALOGO = ["Data", "MateriaId", "ProfessorId", "Tema", "Conteudo"];
const avisoDoDialogo = aviso(CAMPOS_DO_DIALOGO);

const departamentoId = computed(() => Number(route.params.departamentoId));

const turma = ref<DepartamentoVM | null>(null);
const aulas = ref<AulaVM[]>([]);
const busca = ref("");
const filtroSituacao = ref<FiltroSituacaoAula | null>(null);

// Quarto grupo: a situação fica na URL (?situacao=); a busca por tema ou matéria não. A
// chamada e as presenças abertas daqui voltam para este endereço, com o filtro.
usarFiltrosNaUrl({
  situacao: campoOpcao<FiltroSituacaoAula | null>(
    filtroSituacao,
    { "em-aberto": "EmAberto", pendentes: "Pendentes", consolidadas: "Consolidada", "nao-realizadas": "NaoRealizada" },
    null,
  ),
});

const totalPendentes = computed(
  () => aulas.value.filter((a) => a.pendenteFechamento).length,
);

// Revisão de usabilidade (13/12/2026), AU2: aviso sem "(s)" e sem "lance a chamada".
const textoPendentes = computed(() =>
  totalPendentes.value === 1
    ? "1 aula já passou e segue Em aberto. Faça a chamada e consolide, ou marque como Não realizada."
    : `${totalPendentes.value} aulas já passaram e seguem Em aberto. Faça a chamada e consolide, ou marque como Não realizada.`,
);

// AU1: a turma sem nenhuma aula diz o próximo passo. A mensagem de busca ou filtro só
// aparece quando há aulas e a busca ou o filtro escondem todas.
const mensagemListaVazia = computed(() =>
  aulas.value.length === 0
    ? "Esta turma ainda não tem aulas. Use Nova aula para criar a aula e fazer a chamada."
    : "Nenhuma aula encontrada para a busca ou o filtro.",
);

/** Busca local por tema, matéria, professor ou data (dd/mm/aaaa) e filtro por situação (RNF 31.2/31.3). */
const aulasFiltradas = computed(() => {
  const termo = busca.value.trim().toLowerCase();

  return aulas.value.filter((a) => {
    if (!aulaAtendeFiltro(a, filtroSituacao.value)) return false;
    if (!termo) return true;

    return (
      String(a.tema ?? "")
        .toLowerCase()
        .includes(termo) ||
      String(a.nomeMateria ?? "")
        .toLowerCase()
        .includes(termo) ||
      String(a.nomeProfessor ?? "")
        .toLowerCase()
        .includes(termo) ||
      formatarData(a.data).includes(termo)
    );
  });
});

// Cartões: da mais recente para a mais antiga, em blocos de dez.
const aulasOrdenadas = computed(() =>
  [...aulasFiltradas.value].sort(
    (a, b) => new Date(b.data).getTime() - new Date(a.data).getTime(),
  ),
);
const {
  visiveis: aulasVisiveis,
  restantes: aulasRestantes,
  rotulo: aulasRotulo,
  mostrarMais,
} = usarMostrarMais(aulasOrdenadas, 10);

const materias = ref<MateriaVM[]>([]);
const professores = ref<{ id: number; nome: string }[]>([]);

const dialogAberto = ref(false);

// RF45: o mesmo diálogo serve ao cadastro (null) e à edição de uma aula Em aberto.
const aulaEmEdicao = ref<AulaVM | null>(null);

// RF24 / RF32: aula nova só em matéria ativa (a API recusa a inativa). Na edição, a matéria
// atual da aula continua na lista mesmo inativa, marcada, para a aula antiga abrir e ser
// salva com ela; trocar, só por uma ativa.
const opcoesMateria = computed(() => {
  const atual = aulaEmEdicao.value?.materiaId ?? null;
  return materias.value
    .filter((m) => m.ativo || m.id === atual)
    .map((m) => (m.ativo ? m : { ...m, nome: `${m.nome} (inativa)` }));
});
const editando = computed(() => aulaEmEdicao.value !== null);

const form = reactive({
  data: null as Date | null,
  tema: "",
  conteudo: "",
  materiaId: null as number | null,
  professorId: null as number | null,
});

limparAoFechar(dialogAberto);
limparAoAlterar(form);

function abrirChamada(aula: AulaVM) {
  void router.push(`/aulas/${aula.id}/chamada`);
}

function abrirPresencas(aula: AulaVM) {
  void router.push(`/aulas/${aula.id}/presencas`);
}

// Ação principal da aula (ajuste A4): Em aberto faz a chamada; Consolidada abre as
// presenças registradas (CSU09 FA4) com o rótulo curto "Ver presenças", que cabe na
// coluna de sempre; Não realizada continua em "Ver chamada".
function rotuloChamada(aula: AulaVM) {
  if (aula.situacao === "EmAberto") return "Fazer chamada";
  if (aula.situacao === "Consolidada") return "Ver presenças";
  return "Ver chamada";
}

function abrirAcaoPrincipal(aula: AulaVM) {
  if (aula.situacao === "Consolidada") abrirPresencas(aula);
  else abrirChamada(aula);
}

// Ações secundárias do ⋮ (as mesmas nos dois layouts). `visible` segue a situação
// da aula e o perfil (RF33: consolidar/não realizada só Em aberto; reabrir só Admin;
// RF45: editar só Em aberto, excluir só Em aberto e sem registro de presença — CSU09 FA3;
// RNF 33.7 / CSU11 FA2: Não realizada só Em aberto e sem registro de presença).
// Na aula Consolidada, "Ver presenças" já é o botão principal (ajuste A4):
// o item some do ⋮ para não repetir.
function itensAcoes(aula: AulaVM): MenuItem[] {
  const emAberto = aula.situacao === "EmAberto";
  return [
    {
      label: "Ver presenças registradas",
      icon: "pi pi-list-check",
      // Decisão do autor de 16/12/2026: só na Em aberto. A Não realizada nunca tem presenças
      // (a API só marca Não realizada sem registro e só grava chamada em Em aberto), e
      // "Ver chamada" já mostra isso.
      visible: emAberto,
      command: () => abrirPresencas(aula),
    },
    {
      label: "Editar aula",
      icon: "pi pi-pencil",
      visible: emAberto,
      command: () => abrirEditar(aula),
    },
    {
      label: "Consolidar chamada",
      icon: "pi pi-lock",
      visible: emAberto,
      command: () => confirmarConsolidar(aula),
    },
    {
      label: "Marcar como Não realizada",
      icon: "pi pi-ban",
      visible: emAberto && !aula.possuiPresencas,
      command: () => confirmarNaoRealizada(aula),
    },
    {
      label: "Reabrir aula",
      icon: "pi pi-lock-open",
      testid: "aula-reabrir",
      // Única ação que fica no ⋮ mesmo sozinha (decisão do autor de 16/12/2026).
      sempreNoMenu: true,
      visible: !emAberto && podeReabrir.value,
      command: () => confirmarReabrir(aula),
    },
    {
      label: "Excluir aula",
      icon: "pi pi-trash",
      class: "menu-item-perigo",
      testid: "aula-excluir",
      visible: emAberto && !aula.possuiPresencas,
      command: () => confirmarExcluir(aula),
    },
  ];
}

function limparForm() {
  form.data = null;
  form.tema = "";
  form.conteudo = "";
  form.materiaId = null;
  form.professorId = null;
}

// Revisão de usabilidade (13/12/2026), decisão H e R2-AU1: a aula nova já vem com a data de
// hoje, a matéria quando a turma tem uma só ativa, e o professor quando há um só na equipe
// ou quando quem cria é da equipe. Tudo continua editável (a secretaria pode cadastrar antes).
function abrirNovo() {
  clearErrors();
  limparErrosDoDialogo();
  limparForm();
  aulaEmEdicao.value = null;
  form.data = new Date();
  const materiasAtivas = materias.value.filter((m) => m.ativo);
  if (materiasAtivas.length === 1) form.materiaId = materiasAtivas[0]!.id;
  const euNaEquipe = professores.value.find((p) => p.id === autenticacao.pessoaId);
  if (euNaEquipe) form.professorId = euNaEquipe.id;
  else if (professores.value.length === 1) form.professorId = professores.value[0]!.id;
  dialogAberto.value = true;
}

// RF45 / CSU09 FA1: o diálogo abre preenchido com a aula Em aberto escolhida.
function abrirEditar(aula: AulaVM) {
  if (aula.situacao !== "EmAberto") return;

  clearErrors();
  limparErrosDoDialogo();
  const data = new Date(aula.data);
  form.data = Number.isNaN(data.getTime()) ? null : data;
  form.tema = aula.tema ?? "";
  form.conteudo = aula.conteudo ?? "";
  form.materiaId = aula.materiaId || null;
  form.professorId = aula.professorId || null;
  aulaEmEdicao.value = aula;
  dialogAberto.value = true;
}

async function carregarTudo() {
  await run(async () => {
    if (!departamentoId.value) throw new Error("Departamento inválido.");

    turma.value = await obterDepartamento(departamentoId.value);

    const [listaAulas, listaMaterias, listaAtribuicoes] = await Promise.all([
      listarAulasPorDepartamento(departamentoId.value),
      listarMaterias(departamentoId.value),
      listarAtribuicoesPorDepartamento(departamentoId.value, {
        funcao: "Professor",
        ativo: true,
      }),
    ]);

    aulas.value = listaAulas;
    materias.value = listaMaterias;
    professores.value = listaAtribuicoes.map((a) => ({
      id: a.pessoaId,
      nome: a.pessoaNome,
    }));
  }, "Não foi possível carregar as aulas.");
}

function validarFormulario(): boolean {
  limparErrosDoDialogo();
  if (!form.data) errosLocais.Data = "Informe a data da aula.";
  if (!form.materiaId) errosLocais.MateriaId = "Selecione a matéria.";
  if (!form.professorId) errosLocais.ProfessorId = "Selecione o professor.";
  return semErrosLocais();
}

async function salvar() {
  if (!validarFormulario()) return;

  const emEdicao = aulaEmEdicao.value;

  await executarNoDialogo(
    async () => {
      const dados = {
        Data: (form.data as Date).toISOString(),
        Tema: form.tema?.trim() || null,
        Conteudo: form.conteudo?.trim() || null,
        MateriaId: form.materiaId as number,
        ProfessorId: form.professorId as number,
      };

      if (emEdicao) {
        await atualizarAula(emEdicao.id, dados);
        toastSuccess("Aula atualizada com sucesso.", "Atualizada");
      } else {
        await criarAula(dados);
        toastSuccess("Aula criada. Para a chamada, use Fazer chamada.", "Criada");
      }

      dialogAberto.value = false;
      aulaEmEdicao.value = null;
      await recarregarAulas();
    },
    emEdicao
      ? "Não foi possível atualizar a aula."
      : "Não foi possível criar a aula.",
  );
}

// RF45 / CSU09 FA2 (RNFs 45.2 e 45.5): só Em aberto e sem nenhum registro de
// presença; a confirmação é a comum do App.vue.
function confirmarExcluir(aula: AulaVM) {
  if (aula.situacao !== "EmAberto" || aula.possuiPresencas) return;

  confirm.require({
    header: "Excluir aula",
    message: `A aula de ${formatarData(aula.data)} (${aula.nomeMateria}) será excluída definitivamente. Deseja continuar?`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Excluir",
    rejectLabel: "Cancelar",
    accept: async () => {
      await run(async () => {
        await excluirAula(aula.id);
        toastSuccess("Aula excluída com sucesso.", "Excluída");
        await recarregarAulas();
      }, "Não foi possível excluir a aula.");
    },
  });
}

async function recarregarAulas() {
  aulas.value = await listarAulasPorDepartamento(departamentoId.value);
  await recarregarResumoDaTurma?.();
}

// RF33 / CSU11: consolidar exige aula Em aberto e chamada completa. Quando a API
// devolve 400 com alunosSemRegistro[], a mensagem lista os alunos (FA1).
function confirmarConsolidar(aula: AulaVM) {
  if (aula.situacao !== "EmAberto") return;

  confirm.require({
    header: "Consolidar aula",
    message:
      "Ao consolidar, a chamada não poderá mais ser alterada. Deseja continuar?",
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Consolidar",
    rejectLabel: "Cancelar",
    accept: async () => {
      try {
        await run(
          async () => {
            await consolidarAula(aula.id);
            toastSuccess("Aula consolidada com sucesso.", "Consolidada");
            await recarregarAulas();
          },
          "Não foi possível consolidar a aula.",
          { throwOnError: true },
        );
      } catch (e) {
        const semRegistro = extrairAlunosSemRegistro(e);
        if (semRegistro.length > 0) {
          toastWarn(
            `Complete a chamada antes de consolidar. Sem registro: ${semRegistro
              .map((a) => a.nomeAluno)
              .join(", ")}.`,
            "Chamada incompleta",
          );
        }
      }
    },
  });
}

// RF33 / CSU11 FA2: só Em aberto e sem nenhum registro de presença.
function confirmarNaoRealizada(aula: AulaVM) {
  if (aula.situacao !== "EmAberto") return;

  confirm.require({
    header: "Marcar como Não realizada",
    message:
      "A aula será encerrada sem atribuir presença ou falta aos alunos e não entrará nos cálculos de frequência. Deseja continuar?",
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Marcar como Não realizada",
    rejectLabel: "Cancelar",
    accept: async () => {
      await run(async () => {
        await marcarAulaNaoRealizada(aula.id);
        toastSuccess("Aula marcada como Não realizada.", "Não realizada");
        await recarregarAulas();
      }, "Não foi possível marcar a aula como Não realizada.");
    },
  });
}

// RF33 / CSU11 FA3 (RNFs 33.5/33.6): só Admin; Consolidada ou Não realizada
// volta para Em aberto, preservando os registros de presença.
function confirmarReabrir(aula: AulaVM) {
  if (aula.situacao === "EmAberto" || !podeReabrir.value) return;

  confirm.require({
    header: "Reabrir aula",
    message:
      aula.situacao === "Consolidada"
        ? "A aula voltará para Em aberto e os registros de presença serão preservados para correção e nova consolidação. Deseja continuar?"
        : "A aula voltará para Em aberto e poderá receber chamada. Deseja continuar?",
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Reabrir",
    rejectLabel: "Cancelar",
    accept: async () => {
      await run(async () => {
        await reabrirAula(aula.id);
        toastSuccess(
          "Aula reaberta. A situação voltou para Em aberto.",
          "Reaberta",
        );
        await recarregarAulas();
      }, "Não foi possível reabrir a aula.");
    },
  });
}

function formatarData(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString();
}

// Cartão: dia da semana + data ("dom., 11/10/2026").
function formatarDataLonga(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

onMounted(carregarTudo);
</script>

<template>
  <div class="page-container">
    <PageHeader
      :titulo="turma ? `Aulas: ${turma.nome}` : 'Aulas'"
      subtitulo="Cadastre e gerencie as aulas desta turma"
    >
      <template #acoes>
        <Button
          label="Nova aula"
          icon="pi pi-plus"
          data-testid="aulas-nova"
          @click="abrirNovo"
        />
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

    <InlineMessage
      v-if="totalPendentes > 0"
      :texto="textoPendentes"
      tipo="aviso"
    />

    <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap">
      <InputText
        v-model="busca"
        placeholder="Buscar aula"
        aria-label="Buscar aula por tema, matéria, professor ou data"
        style="flex: 1 1 240px; min-width: 0"
      />
      <Dropdown
        v-model="filtroSituacao"
        :options="OPCOES_FILTRO_SITUACAO"
        optionLabel="label"
        optionValue="value"
        showClear
        placeholder="Todas as situações"
        style="flex: 1 1 200px; min-width: 0"
      />
    </div>

    <LoadingOverlay :loading="carregando" texto="Carregando aulas.">
      <!-- Celular: cartões (Etapa 6.4). -->
      <div v-if="compacta" class="lista-cartoes" data-testid="aulas-cartoes">
        <CartaoItem
          v-for="aula in aulasVisiveis"
          :key="aula.id"
          :destaque="aula.pendenteFechamento"
          data-testid="aula-cartao"
        >
          <template #titulo>{{ formatarDataLonga(aula.data) }}</template>
          <template #chips>
            <TagSituacaoAula
              :situacao="aula.situacao"
              :pendenteFechamento="aula.pendenteFechamento"
            />
          </template>
          <template #meta>
            {{ aula.nomeMateria }} · {{ aula.nomeProfessor }}
            <template v-if="aula.tema"><br />Tema: {{ aula.tema }}</template>
          </template>
          <template #acoes>
            <Button
              :label="rotuloChamada(aula)"
              icon="pi pi-clipboard"
              class="acao-principal"
              :severity="aula.situacao === 'EmAberto' ? undefined : 'secondary'"
              :outlined="aula.situacao !== 'EmAberto'"
              :disabled="carregando"
              data-testid="aula-chamada"
              @click="abrirAcaoPrincipal(aula)"
            />
            <MenuAcoes
              :itens="itensAcoes(aula)"
              rotulo="Mais ações da aula"
              :desabilitado="carregando"
            />
          </template>
        </CartaoItem>

        <p v-if="!carregando && aulasVisiveis.length === 0" class="lista-vazia" data-testid="aulas-vazio">
          {{ mensagemListaVazia }}
        </p>

        <Button
          v-if="aulasRestantes > 0"
          :label="aulasRotulo"
          severity="secondary"
          text
          class="mostrar-mais"
          data-testid="aulas-mostrar-mais"
          @click="mostrarMais"
        />
      </div>

      <!-- Desktop: tabela, com a ação principal nomeada e as demais no ⋮. -->
      <DataTable
        v-else
        :value="aulasFiltradas"
        paginator
        :alwaysShowPaginator="false"
        :rows="10"
        rowHover
        sortField="data"
        :sortOrder="-1"
        dataKey="id"
        responsiveLayout="scroll"
      >
        <Column header="Data" style="width: 130px" sortable>
          <template #body="{ data }">
            {{ formatarData(data.data) }}
          </template>
        </Column>

        <Column field="nomeMateria" header="Matéria" sortable />
        <Column field="nomeProfessor" header="Professor" sortable />
        <Column field="tema" header="Tema" />

        <Column header="Situação" style="width: 220px">
          <template #body="{ data }">
            <TagSituacaoAula
              :situacao="data.situacao"
              :pendenteFechamento="data.pendenteFechamento"
            />
          </template>
        </Column>

        <Column header="Ações" style="width: 230px">
          <template #body="{ data }">
            <div style="display: flex; gap: 8px; align-items: center">
              <Button
                :label="rotuloChamada(data)"
                icon="pi pi-clipboard"
                size="small"
                :severity="data.situacao === 'EmAberto' ? undefined : 'secondary'"
                :outlined="data.situacao !== 'EmAberto'"
                :disabled="carregando"
                data-testid="aula-chamada"
                @click="abrirAcaoPrincipal(data)"
              />
              <MenuAcoes
                pequeno
                :itens="itensAcoes(data)"
                rotulo="Mais ações da aula"
                :desabilitado="carregando"
              />
            </div>
          </template>
        </Column>
        <template #empty>
          <div style="padding: 14px; opacity: 0.7" data-testid="aulas-vazio">
            {{ mensagemListaVazia }}
          </div>
        </template>
      </DataTable>
    </LoadingOverlay>

    <Dialog
      v-model:visible="dialogAberto"
      modal
      :closable="!salvando"
      :dismissableMask="false"
      :header="editando ? 'Editar aula' : 'Nova aula'"
      class="dialogo-m"
      data-testid="aula-dialogo"
    >
      <div class="page-container">
        <InlineMessage
          :texto="avisoDoDialogo"
          tipo="erro"
          data-testid="aula-dialogo-erro"
        />
        <LegendaObrigatorio />

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label for="aula-data">Data *</label>
          <Calendar
            v-model="form.data"
            dateFormat="dd/mm/yy"
            showIcon
            inputId="aula-data"
          />
          <FieldError
            data-testid="aula-data-erro"
            :texto="erroDoCampo('Data', 'data')"
          />
        </div>

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label id="aula-materia-rotulo" for="aula-materia">Matéria *</label>
          <Dropdown
            v-model="form.materiaId"
            :options="opcoesMateria"
            optionLabel="nome"
            optionValue="id"
            filter
            placeholder="Selecione a matéria"
            labelId="aula-materia"
            ariaLabelledby="aula-materia-rotulo"
            data-testid="aula-materia"
          />
          <FieldError :texto="erroDoCampo('MateriaId', 'materiaId')" />
        </div>

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label id="aula-professor-rotulo" for="aula-professor">Professor *</label>
          <Dropdown
            v-model="form.professorId"
            :options="professores"
            optionLabel="nome"
            optionValue="id"
            filter
            placeholder="Selecione o professor"
            labelId="aula-professor"
            ariaLabelledby="aula-professor-rotulo"
            data-testid="aula-professor"
          />
          <FieldError :texto="erroDoCampo('ProfessorId', 'professorId')" />
        </div>

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label for="aula-tema">Tema</label>
          <InputText
            id="aula-tema"
            v-model="form.tema"
            placeholder="Ex.: Fé, Salvação"
            maxlength="200"
            data-testid="aula-tema"
          />
          <FieldError :texto="erroDoCampo('Tema', 'tema')" />
        </div>

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label for="aula-conteudo">Conteúdo</label>
          <Textarea
            id="aula-conteudo"
            v-model="form.conteudo"
            rows="3"
            autoResize
            placeholder="Resumo do que será ministrado"
            maxlength="2000"
            data-testid="aula-conteudo"
          />
          <FieldError :texto="erroDoCampo('Conteudo', 'conteudo')" />
        </div>
      </div>

      <template #footer>
        <Button
          label="Cancelar"
          severity="secondary"
          :disabled="salvando"
          data-testid="aula-dialogo-cancelar"
          @click="dialogAberto = false"
        />
        <Button
          label="Salvar"
          icon="pi pi-check"
          :loading="salvando"
          data-testid="aula-salvar"
          @click="salvar"
        />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
/* Coluna Ações: "Fazer chamada", "Ver chamada" e "Ver presenças" com a mesma largura
   mínima e em uma linha só, para o ⋮ ficar na mesma posição em todas as linhas da
   tabela (desktop; ajustes de 10/11 e A4). Nos cartões (abaixo de 768 px) o botão já
   ocupa o espaço que sobra, mais largo que este mínimo. */
[data-testid="aula-chamada"] {
  min-width: 140px;
  justify-content: center;
  white-space: nowrap;
}
</style>
