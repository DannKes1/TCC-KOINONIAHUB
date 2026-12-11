<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import CardIndicador from "../../../components/ui/CardIndicador.vue";
import BotoesExportacao from "../../../components/ui/BotoesExportacao.vue";
import ListaAulasPendentes from "../../../components/ui/ListaAulasPendentes.vue";

import { useAsync } from "../../../aplicacao/composables/useAsync";
import {
  campoData,
  campoDecimal,
  campoInteiro,
  campoOpcao,
  usarFiltrosNaUrl,
} from "../../../aplicacao/composables/usarFiltrosNaUrl";

import Button from "primevue/button";
import Tabs from "primevue/tabs";
import TabList from "primevue/tablist";
import Tab from "primevue/tab";
import TabPanels from "primevue/tabpanels";
import TabPanel from "primevue/tabpanel";
import Dropdown from "primevue/dropdown";
import Calendar from "primevue/calendar";
import InputNumber from "primevue/inputnumber";
import DataTable from "primevue/datatable";
import Column from "primevue/column";
import ColumnGroup from "primevue/columngroup";
import Row from "primevue/row";
import Tag from "primevue/tag";
import Chart from "primevue/chart";
import ProgressBar from "primevue/progressbar";

import { listarDepartamentos } from "../../../aplicacao/servicos/departamentosServico";
import {
  obterFrequenciaTurma,
  obterPainelAcompanhamento,
  obterRankingFaltas,
  obterResumoDia,
  type ResumoDiaVM,
} from "../../../aplicacao/servicos/relatoriosServico";

import type { DepartamentoVM } from "../../../aplicacao/modelos/dtos";
import { textoRegraAcompanhamento } from "../../../aplicacao/dominio/acompanhamento";
import { comTextoSaida, textoSaida } from "../../../aplicacao/dominio/saidaMatricula";

type FrequenciaVM = Awaited<ReturnType<typeof obterFrequenciaTurma>>;
type AcompanhamentoVM = Awaited<ReturnType<typeof obterPainelAcompanhamento>>;
type RankingVM = Awaited<ReturnType<typeof obterRankingFaltas>>;

const { carregando, erro, run, clearErrors } = useAsync();

const turmas = ref<DepartamentoVM[]>([]);
const turmaSelecionadaId = ref<number | null>(null);

// Período padrão: dos últimos 30 dias até hoje.
const HOJE = new Date();
const INICIO_PADRAO = new Date(HOJE.getFullYear(), HOJE.getMonth(), HOJE.getDate() - 30);
const FIM_PADRAO = new Date(HOJE.getFullYear(), HOJE.getMonth(), HOJE.getDate());

const dataInicio = ref<Date | null>(INICIO_PADRAO);
const dataFim = ref<Date | null>(FIM_PADRAO);

const autenticacao = usarAutenticacaoStore();
const isAdministrativo = computed(() => autenticacao.isAdministrativo);

// Ajuste D4: o Professor não tem a aba Resumo do dia, então o subtítulo não a cita.
const subtituloPagina = computed(() =>
  isAdministrativo.value
    ? "Frequência da turma, acompanhamento, ranking de faltas e resumo do dia"
    : "Frequência da turma, acompanhamento e ranking de faltas",
);

const resumo = ref<ResumoDiaVM | null>(null);
const dataResumo = ref<Date | null>(FIM_PADRAO);

const abaAtiva = ref<string>("frequencia");

const frequencia = ref<FrequenciaVM | null>(null);
const acompanhamento = ref<AcompanhamentoVM | null>(null);
const ranking = ref<RankingVM | null>(null);

const tabelaAlunosRef = ref();
const tabelaAulasRef = ref();
const tabelaAcompanhamentoRef = ref();
const tabelaRankingRef = ref();
const tabelaResumoRef = ref();

const topRanking = ref<number>(10);

// RF36: os dois limiares e as faltas consecutivas do crítico são ajustáveis na tela;
// os padrões são os da API (75 %, 50 % e 3).
const limiarAtencao = ref<number>(75);
const limiarCritico = ref<number>(50);
const faltasConsecutivasCritico = ref<number>(3);

// Quarto grupo: turma, período, aba, data do resumo, limiares do acompanhamento e tamanho
// do ranking ficam na URL, restaurados ao voltar ou recarregar. Valor inválido no endereço
// é ignorado (vale o padrão da tela); a aba Resumo do dia só vale para a gestão, e a turma
// só se existir na lista (carregarTurmas).
usarFiltrosNaUrl({
  turma: campoInteiro<number | null>(turmaSelecionadaId, null, 1, Number.MAX_SAFE_INTEGER),
  inicio: campoData(dataInicio, INICIO_PADRAO),
  fim: campoData(dataFim, FIM_PADRAO),
  aba: campoOpcao(
    abaAtiva,
    isAdministrativo.value
      ? { frequencia: "frequencia", acompanhamento: "acompanhamento", ranking: "ranking", resumo: "resumo" }
      : { frequencia: "frequencia", acompanhamento: "acompanhamento", ranking: "ranking" },
    "frequencia",
  ),
  data: campoData(dataResumo, FIM_PADRAO),
  atencao: campoDecimal(limiarAtencao, 75, 0, 100),
  critico: campoDecimal(limiarCritico, 50, 0, 100),
  faltas: campoInteiro(faltasConsecutivasCritico, 3, 1, 50),
  top: campoInteiro(topRanking, 10, 1, 100),
});

// Período invertido no endereço (fim antes do início): vale o período padrão.
if (dataInicio.value && dataFim.value && dataFim.value < dataInicio.value) {
  dataInicio.value = INICIO_PADRAO;
  dataFim.value = FIM_PADRAO;
}

// Corretiva G5: a regra aplicada, com os valores digitados, fica escrita abaixo dos filtros.
const regraAcompanhamento = computed(() =>
  textoRegraAcompanhamento(
    limiarAtencao.value,
    limiarCritico.value,
    faltasConsecutivasCritico.value,
  ),
);

const CORES = {
  verde: "#234f32",
  verdeBg: "#edf5f0",
  sucesso: "#2e7d4a",
  alerta: "#b45309",
  perigo: "#b83232",
};

function corClassificacao(c: string): "danger" | "warn" {
  return c === "Critico" ? "danger" : "warn";
}

function rotuloClassificacao(c: string): string {
  return c === "Critico" ? "Crítico" : "Atenção";
}

// Motivos do Acompanhamento numa frase só: separados por vírgula e, a partir do
// segundo, com inicial minúscula ("3 faltas consecutivas, frequência crítica (40%)").
function textoMotivos(motivos: string[] | null | undefined): string {
  return (motivos ?? [])
    .map((m, i) => (i === 0 ? m : m.charAt(0).toLocaleLowerCase("pt-BR") + m.slice(1)))
    .join(", ");
}

function formatarPercentual(v: number | null | undefined): string {
  const n = Number(v ?? 0);
  return `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

function toYmd(d: Date | null): string | undefined {
  if (!d) return undefined;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatarData(valor?: string | null) {
  if (!valor) return "-";
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString("pt-BR");
}

const nomeTurmaSelecionada = computed(
  () => turmas.value.find((t) => t.id === turmaSelecionadaId.value)?.nome ?? "",
);

const periodoFormatado = computed(() => {
  const inicio = dataInicio.value
    ? dataInicio.value.toLocaleDateString("pt-BR")
    : "-";
  const fim = dataFim.value ? dataFim.value.toLocaleDateString("pt-BR") : "-";
  return `${inicio} a ${fim}`;
});

function nomeArquivo(prefixo: string): string {
  const nome = (nomeTurmaSelecionada.value || "turma")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "-")
    .toLowerCase();
  return `${prefixo}-${nome}`;
}

const filtroValido = computed(() => {
  if (!turmaSelecionadaId.value) return false;
  if (dataInicio.value && dataFim.value)
    return dataFim.value >= dataInicio.value;
  return true;
});

const podeBuscar = computed(() =>
  abaAtiva.value === "resumo" ? !!dataResumo.value : filtroValido.value,
);

const dadosGraficoAulas = computed(() => {
  const aulas = [...(frequencia.value?.aulas ?? [])]
    .filter(
      (a: any) =>
        Number(a.presentes ?? 0) + Number(a.ausentesMarcados ?? 0) > 0,
    )
    .sort(
      (a: any, b: any) =>
        new Date(a.data).getTime() - new Date(b.data).getTime(),
    );
  return {
    labels: aulas.map((a: any) => formatarData(a.data)),
    datasets: [
      {
        label: "% de presença",
        data: aulas.map((a: any) => Number(a.percentualPresenca ?? 0)),
        borderColor: CORES.verde,
        backgroundColor: "rgba(35, 79, 50, 0.12)",
        pointBackgroundColor: CORES.verde,
        pointRadius: 4,
        fill: true,
        tension: 0.3,
        // A curva suave não passa dos pontos (nem acima de 100 % nem abaixo de 0 %), e
        // os pontos de 100 % aparecem inteiros, sem corte na borda do eixo.
        cubicInterpolationMode: "monotone",
        clip: false,
      },
    ],
  };
});

const opcoesGraficoAulas: any = {
  responsive: true,
  maintainAspectRatio: false,
  // Respiro acima da linha de 100 %, para os pontos não encostarem no topo do cartão.
  layout: { padding: { top: 14 } },
  scales: {
    y: {
      min: 0,
      max: 100,
      ticks: { callback: (v: any) => `${v}%` },
      grid: { color: "#eeeeee" },
    },
    x: { grid: { display: false } },
  },
  plugins: {
    legend: { display: false },
    tooltip: {
      callbacks: {
        label: (ctx: any) => ` ${formatarPercentual(ctx.parsed.y)} de presença`,
      },
    },
  },
};

const dadosGraficoSituacao = computed(() => {
  const painel = acompanhamento.value;
  if (!painel) return null;

  const regulares = Math.max(
    0,
    painel.totalAlunos - painel.totalCritico - painel.totalAtencao,
  );

  return {
    labels: ["Crítico", "Atenção", "Regulares"],
    datasets: [
      {
        data: [painel.totalCritico, painel.totalAtencao, regulares],
        backgroundColor: [CORES.perigo, CORES.alerta, CORES.sucesso],
        borderColor: "#ffffff",
        borderWidth: 2,
      },
    ],
  };
});

const opcoesGraficoSituacao: any = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: "62%",
  plugins: { legend: { position: "bottom" } },
};

const itensRankingOrdenados = computed(() =>
  comTextoSaida(
    [...(ranking.value?.itens ?? [])].sort(
      (a: any, b: any) =>
        Number(b.faltasTotais ?? 0) - Number(a.faltasTotais ?? 0),
    ),
  ),
);

// RF35: aluno sem nenhuma aula no período (matrícula recente, sem registro em aula
// Consolidada) mostra um traço no lugar de 0%, que se confundiria com 0% de presença.
function semAulasNoPeriodo(item: { totalAulas?: number | null }): boolean {
  return Number(item.totalAulas ?? 0) === 0;
}

// RF35 / RF37: as linhas da frequência levam para o CSV o texto da saída e o percentual
// como aparece na tela (o traço de quem não teve aula).
const alunosFrequencia = computed(() =>
  comTextoSaida(frequencia.value?.alunos ?? []).map((a) => ({
    ...a,
    percentualCsv: semAulasNoPeriodo(a) ? "—" : a.percentualPresenca,
  })),
);

const dadosGraficoRanking = computed(() => ({
  labels: itensRankingOrdenados.value.map((i: any) => i.nomeAluno),
  datasets: [
    {
      label: "Faltas no período",
      data: itensRankingOrdenados.value.map((i: any) =>
        Number(i.faltasTotais ?? 0),
      ),
      backgroundColor: "rgba(184, 50, 50, 0.75)",
      borderRadius: 4,
    },
  ],
}));

const opcoesGraficoRanking: any = {
  indexAxis: "y",
  responsive: true,
  maintainAspectRatio: false,
  scales: {
    x: { ticks: { precision: 0 }, grid: { color: "#eeeeee" } },
    y: { grid: { display: false } },
  },
  plugins: { legend: { display: false } },
};

// Soma das aulas Em aberto das turmas na data (inclui as de hoje, que ainda não são pendentes).
const totalAulasEmAbertoResumo = computed(() =>
  (resumo.value?.turmas ?? []).reduce((acc, t) => acc + t.aulasEmAberto, 0),
);

const alturaGraficoRanking = computed(() => {
  const quantidade = itensRankingOrdenados.value.length;
  return `${Math.max(180, quantidade * 34 + 60)}px`;
});

// Turma padrão: a primeira ativa da lista (ou a primeira, se nenhuma estiver ativa).
function turmaPadrao(): number | null {
  const primeiraAtiva = turmas.value.find((t) => t.ativo);
  return primeiraAtiva?.id ?? turmas.value[0]?.id ?? null;
}

async function carregarTurmas() {
  await run(async () => {
    turmas.value = await listarDepartamentos();

    // Sem turma, ou com turma do endereço que não está na lista: vale a padrão.
    const id = turmaSelecionadaId.value;
    if (!id || !turmas.value.some((t) => t.id === id)) {
      turmaSelecionadaId.value = turmaPadrao();
    }
  }, "Não foi possível carregar as turmas.");
}

async function buscarFrequencia() {
  await run(async () => {
    frequencia.value = await obterFrequenciaTurma({
      departamentoId: turmaSelecionadaId.value as number,
      dataInicio: toYmd(dataInicio.value),
      dataFim: toYmd(dataFim.value),
    });
  }, "Não foi possível carregar a frequência.");
}

async function buscarAcompanhamento() {
  await run(async () => {
    acompanhamento.value = await obterPainelAcompanhamento({
      departamentoId: turmaSelecionadaId.value as number,
      dataInicio: toYmd(dataInicio.value),
      dataFim: toYmd(dataFim.value),
      limiarAtencao: limiarAtencao.value,
      limiarCritico: limiarCritico.value,
      faltasConsecutivasCritico: faltasConsecutivasCritico.value,
    });
  }, "Não foi possível carregar o acompanhamento.");
}

async function buscarRanking() {
  await run(async () => {
    ranking.value = await obterRankingFaltas({
      departamentoId: turmaSelecionadaId.value as number,
      dataInicio: toYmd(dataInicio.value),
      dataFim: toYmd(dataFim.value),
      top: topRanking.value,
    });
  }, "Não foi possível carregar o ranking de faltas.");
}

async function buscarResumo() {
  const dia = toYmd(dataResumo.value);
  if (!dia) {
    erro.value = "Informe a data do resumo.";
    return;
  }
  await run(async () => {
    resumo.value = await obterResumoDia(dia);
  }, "Não foi possível carregar o resumo do dia.");
}

function buscar() {
  clearErrors();
  if (abaAtiva.value === "resumo") return buscarResumo();
  if (!filtroValido.value) {
    erro.value = "Selecione uma turma e verifique o período.";
    return;
  }
  if (abaAtiva.value === "acompanhamento") return buscarAcompanhamento();
  if (abaAtiva.value === "ranking") return buscarRanking();
  return buscarFrequencia();
}

function carregarAbaSeVazia() {
  if (abaAtiva.value === "resumo") {
    if (!resumo.value) void buscarResumo();
    return;
  }
  if (!filtroValido.value) return;
  if (abaAtiva.value === "frequencia" && !frequencia.value) {
    void buscarFrequencia();
  } else if (abaAtiva.value === "acompanhamento" && !acompanhamento.value) {
    void buscarAcompanhamento();
  } else if (abaAtiva.value === "ranking" && !ranking.value) {
    void buscarRanking();
  }
}

watch(abaAtiva, () => {
  clearErrors();
  carregarAbaSeVazia();
});

watch(turmaSelecionadaId, () => {
  // O endereço sem turma (por exemplo, o menu leva de novo a esta tela): a padrão.
  if (turmaSelecionadaId.value === null && turmas.value.length > 0) {
    turmaSelecionadaId.value = turmaPadrao();
    return;
  }
  frequencia.value = null;
  acompanhamento.value = null;
  ranking.value = null;
  clearErrors();
  carregarAbaSeVazia();
});

function exportarCsv(tabela: { exportCSV?: () => void } | undefined) {
  tabela?.exportCSV?.();
}

function imprimir() {
  window.print();
}

onMounted(async () => {
  const turmaDoEndereco = turmaSelecionadaId.value;
  await carregarTurmas();
  // Turma restaurada do endereço e válida: o valor não mudou e o watch da turma não
  // dispara, então a aba é carregada aqui (também a do resumo, que não depende de turma).
  if (turmaSelecionadaId.value === turmaDoEndereco) carregarAbaSeVazia();
});
</script>

<template>
  <div class="page-container pagina-relatorios">
    <PageHeader
      titulo="Relatórios EBD"
      :subtitulo="subtituloPagina"
    >
      <template #acoes>
        <div class="acoes-cabecalho nao-imprimir">
          <BotoesExportacao
            :csv="false"
            imprimir
            :desabilitado="carregando"
            @imprimir="imprimir"
          />
          <Button
            label="Buscar"
            icon="pi pi-search"
            :loading="carregando"
            :disabled="!podeBuscar"
            @click="buscar"
          />
        </div>
      </template>
    </PageHeader>

    <div class="apenas-impressao cabecalho-impressao">
      <strong>KoinoniaHub · Relatórios EBD</strong>
      <span v-if="abaAtiva === 'resumo'">
        Resumo do dia ·
        {{ dataResumo ? dataResumo.toLocaleDateString("pt-BR") : "-" }}
      </span>
      <span v-else>
        {{ nomeTurmaSelecionada || "Turma não selecionada" }} ·
        {{ periodoFormatado }}
      </span>
    </div>

    <InlineMessage :texto="erro" tipo="erro" />

    <div class="filtros-relatorios nao-imprimir">
      <template v-if="abaAtiva !== 'resumo'">
        <div class="filtro-campo filtro-turma">
          <label id="relatorio-filtro-turma-rotulo" for="relatorio-filtro-turma"
            >Turma</label
          >
          <Dropdown
            v-model="turmaSelecionadaId"
            :options="turmas"
            optionLabel="nome"
            optionValue="id"
            placeholder="Selecione..."
            filter
            labelId="relatorio-filtro-turma"
            ariaLabelledby="relatorio-filtro-turma-rotulo"
            data-testid="relatorio-turma"
          />
        </div>

        <div class="filtro-campo">
          <label for="relatorio-filtro-data-inicio">Data início</label>
          <Calendar
            v-model="dataInicio"
            dateFormat="dd/mm/yy"
            showIcon
            inputId="relatorio-filtro-data-inicio"
          />
        </div>

        <div class="filtro-campo">
          <label for="relatorio-filtro-data-fim">Data fim</label>
          <Calendar
            v-model="dataFim"
            dateFormat="dd/mm/yy"
            showIcon
            inputId="relatorio-filtro-data-fim"
          />
        </div>
      </template>

      <template v-if="abaAtiva === 'resumo'">
        <div class="filtro-campo">
          <label for="relatorio-filtro-data-resumo">Data</label>
          <Calendar
            v-model="dataResumo"
            dateFormat="dd/mm/yy"
            showIcon
            inputId="relatorio-filtro-data-resumo"
          />
        </div>
      </template>

      <template v-if="abaAtiva === 'acompanhamento'">
        <div class="filtro-campo">
          <label for="relatorio-filtro-limiar-atencao" data-testid="relatorio-limiar-atencao-rotulo">Atenção se frequência ≤ (%)</label>
          <InputNumber
            v-model="limiarAtencao"
            :min="0"
            :max="100"
            suffix=" %"
            inputId="relatorio-filtro-limiar-atencao"
          />
        </div>
        <div class="filtro-campo">
          <label for="relatorio-filtro-limiar-critico" data-testid="relatorio-limiar-critico-rotulo">Crítico se frequência ≤ (%)</label>
          <InputNumber
            v-model="limiarCritico"
            :min="0"
            :max="100"
            suffix=" %"
            inputId="relatorio-filtro-limiar-critico"
          />
        </div>
        <div class="filtro-campo">
          <label for="relatorio-filtro-faltas-seguidas" data-testid="relatorio-faltas-seguidas-rotulo">Crítico se faltas seguidas ≥</label>
          <InputNumber
            v-model="faltasConsecutivasCritico"
            :min="1"
            :max="50"
            inputId="relatorio-filtro-faltas-seguidas"
          />
        </div>
      </template>

      <template v-if="abaAtiva === 'ranking'">
        <div class="filtro-campo">
          <label for="relatorio-filtro-top-ranking">Qtd. no ranking (top)</label>
          <InputNumber
            v-model="topRanking"
            :min="1"
            :max="100"
            inputId="relatorio-filtro-top-ranking"
          />
        </div>
      </template>
    </div>

    <p
      v-if="abaAtiva === 'acompanhamento'"
      class="regra-acompanhamento"
      data-testid="relatorio-acompanhamento-regra"
    >
      {{ regraAcompanhamento }}
    </p>

    <LoadingOverlay :loading="carregando" texto="Gerando relatório...">
      <Tabs v-model:value="abaAtiva">
        <TabList class="nao-imprimir">
          <Tab value="frequencia">Frequência da turma</Tab>
          <Tab value="acompanhamento">Acompanhamento</Tab>
          <Tab value="ranking">Ranking de faltas</Tab>
          <Tab v-if="isAdministrativo" value="resumo">Resumo do dia</Tab>
        </TabList>

        <TabPanels>
          <TabPanel value="frequencia">
            <div v-if="frequencia" class="conteudo-relatorio">
              <div class="linha-indicadores">
                <CardIndicador
                  rotulo="Aulas consolidadas"
                  :valor="frequencia.totalAulas"
                  icone="pi pi-calendar"
                  data-testid="relatorio-total-aulas"
                />
                <CardIndicador
                  rotulo="Alunos"
                  :valor="frequencia.totalAlunos"
                  icone="pi pi-users"
                />
                <CardIndicador
                  rotulo="Presenças"
                  :valor="frequencia.totalPresentes"
                  icone="pi pi-check-circle"
                  tom="sucesso"
                  data-testid="relatorio-total-presentes"
                />
                <CardIndicador
                  rotulo="% Presença geral"
                  :valor="
                    formatarPercentual(frequencia.percentualPresencaGeral)
                  "
                  icone="pi pi-chart-line"
                />
              </div>

              <ListaAulasPendentes :aulas="frequencia.aulasPendentes" />

              <div v-if="frequencia.aulas.length" class="card-bloco">
                <h3 class="titulo-secao">Evolução da presença por aula</h3>
                <div class="grafico-area">
                  <Chart
                    type="line"
                    class="grafico"
                    :data="dadosGraficoAulas"
                    :options="opcoesGraficoAulas"
                  />
                </div>
              </div>

              <div class="card-bloco">
                <div class="secao-cabecalho">
                  <h3 class="titulo-secao">Alunos</h3>
                  <BotoesExportacao @csv="exportarCsv(tabelaAlunosRef)" />
                </div>
                <DataTable
                  ref="tabelaAlunosRef"
                  :value="alunosFrequencia"
                  paginator
                  :rows="10"
                  rowHover
                  dataKey="matriculaId"
                  responsiveLayout="scroll"
                  :exportFilename="nomeArquivo('frequencia-alunos')"
                >
                  <Column field="nomeAluno" header="Aluno" sortable>
                    <template #body="{ data }">
                      <span>{{ data.nomeAluno }}</span>
                      <Tag
                        v-if="textoSaida(data)"
                        class="tag-saida"
                        severity="secondary"
                        :value="textoSaida(data) ?? ''"
                        data-testid="frequencia-aluno-saida"
                      />
                    </template>
                  </Column>
                  <!-- Só no CSV: a etiqueta "Saiu em" da coluna Aluno não é exportada. -->
                  <Column field="saida" header="Saída" hidden />
                  <Column
                    field="presentes"
                    header="Presenças"
                    style="width: 120px"
                    sortable
                  />
                  <Column
                    field="ausentesMarcados"
                    header="Faltas"
                    style="width: 110px"
                    sortable
                  />
                  <Column
                    field="percentualPresenca"
                    header="% Presença"
                    style="width: 220px"
                    sortable
                    :exportable="false"
                  >
                    <template #body="{ data }">
                      <span
                        v-if="semAulasNoPeriodo(data)"
                        class="sem-aulas"
                        title="Sem aulas no período"
                        data-testid="frequencia-aluno-sem-aulas"
                        >—</span
                      >
                      <div v-else class="celula-presenca">
                        <ProgressBar
                          class="barra-presenca"
                          :value="Number(data.percentualPresenca ?? 0)"
                          :showValue="false"
                        />
                        <span>{{
                          formatarPercentual(data.percentualPresenca)
                        }}</span>
                      </div>
                    </template>
                  </Column>
                  <!-- Só no CSV: o percentual como na tela, com o traço de quem não teve aula. -->
                  <Column field="percentualCsv" header="% Presença" hidden />
                </DataTable>
              </div>

              <div class="card-bloco">
                <div class="secao-cabecalho">
                  <h3 class="titulo-secao">Aulas</h3>
                  <BotoesExportacao @csv="exportarCsv(tabelaAulasRef)" />
                </div>
                <DataTable
                  ref="tabelaAulasRef"
                  :value="frequencia.aulas"
                  paginator
                  :rows="10"
                  rowHover
                  dataKey="aulaId"
                  responsiveLayout="scroll"
                  :exportFilename="nomeArquivo('frequencia-aulas')"
                  data-testid="relatorio-frequencia-aulas"
                >
                  <Column
                    field="data"
                    header="Data"
                    style="width: 120px"
                    sortable
                  >
                    <template #body="{ data }">
                      {{ formatarData(data.data) }}
                    </template>
                  </Column>
                  <Column field="tema" header="Tema" />
                  <Column
                    field="presentes"
                    header="Presentes"
                    style="width: 120px"
                    sortable
                  />
                  <Column
                    field="ausentesMarcados"
                    header="Ausentes"
                    style="width: 110px"
                    sortable
                  />
                  <Column
                    field="percentualPresenca"
                    header="% Presença"
                    style="width: 130px"
                    sortable
                  >
                    <template #body="{ data }">
                      {{ formatarPercentual(data.percentualPresenca) }}
                    </template>
                  </Column>
                </DataTable>
              </div>
            </div>

            <InlineMessage
              v-else
              texto="Selecione uma turma para gerar o relatório de frequência."
              tipo="info"
            />
          </TabPanel>

          <TabPanel value="acompanhamento">
            <!-- Corretiva G5: o que o relatório é, conforme RelatorioEbdServico
                 (ObterPainelAcompanhamentoAsync). Sai também na impressão. -->
            <p
              v-if="abaAtiva === 'acompanhamento'"
              class="descricao-acompanhamento"
              data-testid="relatorio-acompanhamento-descricao"
            >
              Este relatório aponta os alunos que precisam de acompanhamento: para cada
              aluno com matrícula ativa na turma, no período escolhido, calcula a frequência
              (presenças divididas pelas aulas consolidadas em que o aluno tem chamada
              registrada) e as faltas seguidas mais recentes (contadas da última aula
              consolidada para trás, até a última presença), e classifica em Crítico,
              Atenção ou regular. A lista mostra só Crítico e Atenção. Ajuste os limiares
              conforme o critério da igreja.
            </p>
            <div v-if="acompanhamento" class="conteudo-relatorio">
              <div class="linha-indicadores">
                <CardIndicador
                  rotulo="Críticos"
                  :valor="acompanhamento.totalCritico"
                  icone="pi pi-exclamation-triangle"
                  tom="perigo"
                />
                <CardIndicador
                  rotulo="Em atenção"
                  :valor="acompanhamento.totalAtencao"
                  icone="pi pi-flag"
                  tom="alerta"
                />
                <CardIndicador
                  rotulo="Alunos analisados"
                  :valor="acompanhamento.totalAlunos"
                  icone="pi pi-users"
                />
                <CardIndicador
                  rotulo="Aulas consolidadas"
                  :valor="acompanhamento.totalAulas"
                  icone="pi pi-calendar"
                />
              </div>

              <ListaAulasPendentes :aulas="acompanhamento.aulasPendentes" />

              <div
                v-if="dadosGraficoSituacao && acompanhamento.totalAlunos > 0"
                class="card-bloco"
              >
                <h3 class="titulo-secao">Distribuição da turma por situação</h3>
                <div class="grafico-area grafico-rosca">
                  <Chart
                    type="doughnut"
                    class="grafico"
                    :data="dadosGraficoSituacao"
                    :options="opcoesGraficoSituacao"
                  />
                </div>
              </div>

              <InlineMessage
                v-if="acompanhamento.alunos.length === 0"
                texto="Nenhum aluno em situação de atenção no período."
                tipo="sucesso"
              />

              <div v-else class="card-bloco">
                <div class="secao-cabecalho">
                  <h3 class="titulo-secao">Alunos em atenção</h3>
                  <BotoesExportacao
                    @csv="exportarCsv(tabelaAcompanhamentoRef)"
                  />
                </div>
                <DataTable
                  ref="tabelaAcompanhamentoRef"
                  :value="acompanhamento.alunos"
                  paginator
                  :rows="10"
                  rowHover
                  dataKey="matriculaId"
                  responsiveLayout="scroll"
                  :exportFilename="nomeArquivo('acompanhamento')"
                >
                  <Column field="nomeAluno" header="Aluno" sortable />
                  <Column
                    field="classificacao"
                    header="Situação"
                    style="width: 120px"
                    sortable
                  >
                    <template #body="{ data }">
                      <Tag
                        :severity="corClassificacao(data.classificacao)"
                        :value="rotuloClassificacao(data.classificacao)"
                      />
                    </template>
                  </Column>
                  <Column
                    field="percentualPresenca"
                    header="% Presença"
                    style="width: 120px"
                    sortable
                  >
                    <template #body="{ data }">
                      {{ formatarPercentual(data.percentualPresenca) }}
                    </template>
                  </Column>
                  <Column
                    field="faltasConsecutivas"
                    header="Faltas seguidas"
                    style="width: 140px"
                    sortable
                  />
                  <Column
                    field="dataUltimaPresenca"
                    header="Última presença"
                    style="width: 140px"
                    sortable
                  >
                    <template #body="{ data }">
                      {{ formatarData(data.dataUltimaPresenca) }}
                    </template>
                  </Column>
                  <Column field="motivos" header="Motivos">
                    <template #body="{ data }">
                      {{ textoMotivos(data.motivos) }}
                    </template>
                  </Column>
                </DataTable>
              </div>
            </div>

            <InlineMessage
              v-else
              texto="Selecione uma turma para gerar o painel de acompanhamento."
              tipo="info"
            />
          </TabPanel>

          <TabPanel v-if="isAdministrativo" value="resumo">
            <div v-if="resumo" class="conteudo-relatorio">
              <div class="linha-indicadores">
                <CardIndicador
                  rotulo="Presentes"
                  :valor="resumo.totalPresentes"
                  icone="pi pi-check-circle"
                />
                <CardIndicador
                  rotulo="Ausentes"
                  :valor="resumo.totalAusentes"
                  icone="pi pi-times-circle"
                />
                <CardIndicador
                  rotulo="Visitantes"
                  :valor="resumo.totalVisitantes"
                  icone="pi pi-user-plus"
                />
                <CardIndicador
                  rotulo="Geral do dia"
                  :valor="resumo.totalPresentes + resumo.totalVisitantes"
                  icone="pi pi-users"
                />
                <CardIndicador
                  rotulo="Aulas consolidadas"
                  :valor="resumo.totalAulasConsolidadas"
                  icone="pi pi-lock"
                  tom="sucesso"
                />
                <CardIndicador
                  rotulo="Não realizadas"
                  :valor="resumo.totalAulasNaoRealizadas"
                  icone="pi pi-ban"
                />
                <CardIndicador
                  rotulo="Pendentes de fechamento"
                  :valor="resumo.totalAulasPendentes"
                  icone="pi pi-exclamation-triangle"
                  :tom="resumo.totalAulasPendentes > 0 ? 'alerta' : 'padrao'"
                />
              </div>

              <InlineMessage
                texto="Os totais consideram apenas aulas Consolidadas. Aulas Não realizadas e aulas em aberto já ocorridas são listadas separadamente."
                tipo="info"
              />

              <InlineMessage
                v-if="!resumo.turmas.some((t) => t.temChamada)"
                texto="Nenhuma aula consolidada com chamada nesta data."
                tipo="aviso"
              />

              <div class="card-bloco">
                <div class="secao-cabecalho">
                  <h3 class="titulo-secao">Resumo por turma</h3>
                  <BotoesExportacao @csv="exportarCsv(tabelaResumoRef)" />
                </div>
                <DataTable
                  ref="tabelaResumoRef"
                  :value="resumo.turmas"
                  stripedRows
                  exportFilename="resumo-do-dia"
                  responsiveLayout="scroll"
                >
                  <Column field="nome" header="Turma" />
                  <Column
                    header="Situação das aulas"
                    style="min-width: 260px"
                    :exportable="false"
                  >
                    <template #body="{ data }">
                      <div style="display: flex; gap: 6px; flex-wrap: wrap">
                        <Tag
                          v-if="data.aulasConsolidadas > 0"
                          :value="`${data.aulasConsolidadas} consolidada(s)`"
                          severity="success"
                        />
                        <Tag
                          v-if="data.aulasNaoRealizadas > 0"
                          :value="`${data.aulasNaoRealizadas} não realizada(s)`"
                          severity="secondary"
                        />
                        <Tag
                          v-if="data.aulasEmAberto > 0"
                          :value="
                            data.pendenteFechamento
                              ? `${data.aulasEmAberto} pendente(s) de fechamento`
                              : `${data.aulasEmAberto} em aberto`
                          "
                          :severity="
                            data.pendenteFechamento ? 'warn' : 'info'
                          "
                        />
                        <span
                          v-if="
                            data.aulasConsolidadas +
                              data.aulasNaoRealizadas +
                              data.aulasEmAberto ===
                            0
                          "
                          style="opacity: 0.6"
                          >Sem aula</span
                        >
                      </div>
                    </template>
                  </Column>
                  <Column
                    field="aulasConsolidadas"
                    header="Consolidadas"
                    style="width: 120px"
                  />
                  <Column
                    field="aulasNaoRealizadas"
                    header="Não realizadas"
                    style="width: 130px"
                  />
                  <Column
                    field="aulasEmAberto"
                    header="Em aberto"
                    style="width: 110px"
                  />
                  <Column
                    field="presentes"
                    header="Presentes"
                    style="width: 110px"
                  />
                  <Column
                    field="ausentes"
                    header="Ausentes"
                    style="width: 110px"
                  />
                  <Column
                    field="visitantes"
                    header="Visitantes"
                    style="width: 110px"
                  />

                  <ColumnGroup type="footer">
                    <Row>
                      <Column
                        footer="Totais (só aulas Consolidadas)"
                        :colspan="2"
                        footerStyle="text-align: right"
                      />
                      <Column :footer="String(resumo.totalAulasConsolidadas)" />
                      <Column
                        :footer="String(resumo.totalAulasNaoRealizadas)"
                      />
                      <Column :footer="String(totalAulasEmAbertoResumo)" />
                      <Column :footer="String(resumo.totalPresentes)" />
                      <Column :footer="String(resumo.totalAusentes)" />
                      <Column :footer="String(resumo.totalVisitantes)" />
                    </Row>
                  </ColumnGroup>
                </DataTable>
              </div>

              <ListaAulasPendentes
                :aulas="resumo.aulasPendentes"
                mostrarTurma
              />
              <ListaAulasPendentes
                :aulas="resumo.aulasNaoRealizadas"
                tipo="nao-realizadas"
                mostrarTurma
              />
            </div>

            <InlineMessage
              v-else
              texto="Selecione a data e clique em Buscar para gerar o resumo do dia."
              tipo="info"
            />
          </TabPanel>

          <TabPanel value="ranking">
            <div v-if="ranking" class="conteudo-relatorio">
              <ListaAulasPendentes :aulas="ranking.aulasPendentes" />

              <InlineMessage
                v-if="ranking.itens.length === 0"
                texto="Nenhuma falta registrada em aula consolidada no período para esta turma."
                tipo="sucesso"
              />

              <template v-else>
                <div class="card-bloco">
                  <h3 class="titulo-secao">
                    Alunos com mais faltas no período
                  </h3>
                  <div
                    class="grafico-area"
                    :style="{ height: alturaGraficoRanking }"
                  >
                    <Chart
                      type="bar"
                      class="grafico"
                      :data="dadosGraficoRanking"
                      :options="opcoesGraficoRanking"
                    />
                  </div>
                </div>

                <div class="card-bloco">
                  <div class="secao-cabecalho">
                    <h3 class="titulo-secao">Detalhamento</h3>
                    <BotoesExportacao @csv="exportarCsv(tabelaRankingRef)" />
                  </div>
                  <DataTable
                    ref="tabelaRankingRef"
                    :value="itensRankingOrdenados"
                    paginator
                    :rows="10"
                    rowHover
                    dataKey="matriculaId"
                    responsiveLayout="scroll"
                    :exportFilename="nomeArquivo('ranking-faltas')"
                  >
                    <Column header="#" style="width: 70px" :exportable="false">
                      <template #body="{ index }">
                        {{ index + 1 }}
                      </template>
                    </Column>
                    <Column field="nomeAluno" header="Aluno" sortable>
                      <template #body="{ data }">
                        <span>{{ data.nomeAluno }}</span>
                        <Tag
                          v-if="textoSaida(data)"
                          class="tag-saida"
                          severity="secondary"
                          :value="textoSaida(data) ?? ''"
                          data-testid="ranking-aluno-saida"
                        />
                      </template>
                    </Column>
                    <!-- Só no CSV: a etiqueta "Saiu em" da coluna Aluno não é exportada. -->
                    <Column field="saida" header="Saída" hidden />
                    <Column
                      field="faltasTotais"
                      header="Faltas"
                      style="width: 110px"
                      sortable
                    />
                    <Column
                      field="presentes"
                      header="Presenças"
                      style="width: 120px"
                      sortable
                    />
                    <Column
                      field="totalAulas"
                      header="Aulas"
                      style="width: 100px"
                      sortable
                    />
                    <Column
                      field="percentualPresenca"
                      header="% Presença"
                      style="width: 220px"
                      sortable
                    >
                      <template #body="{ data }">
                        <div class="celula-presenca">
                          <ProgressBar
                            class="barra-presenca"
                            :value="Number(data.percentualPresenca ?? 0)"
                            :showValue="false"
                          />
                          <span>{{
                            formatarPercentual(data.percentualPresenca)
                          }}</span>
                        </div>
                      </template>
                    </Column>
                  </DataTable>
                </div>
              </template>
            </div>

            <InlineMessage
              v-else
              texto="Selecione uma turma para gerar o ranking de faltas."
              tipo="info"
            />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </LoadingOverlay>
  </div>
</template>

<style scoped>
.acoes-cabecalho {
  display: flex;
  gap: 8px;
}

.filtros-relatorios {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-end;
}

.filtro-campo {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 150px;
}

.filtro-turma {
  min-width: 260px;
}

/* Corretiva G5 (RF36): regra do Acompanhamento em texto corrido, quebra em 360 px. */
.descricao-acompanhamento {
  margin: 0 0 14px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--ipb-cinza, #4d4d4d);
  overflow-wrap: anywhere;
}

.regra-acompanhamento {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--ipb-cinza, #4d4d4d);
  overflow-wrap: anywhere;
}

.conteudo-relatorio {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.linha-indicadores {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.card-bloco {
  background: var(--ipb-branco, #fff);
  border: 1px solid var(--ipb-cinza-borda, #e2e2e2);
  border-radius: 12px;
  padding: 14px 16px;
}

.titulo-secao {
  margin: 0 0 10px;
  font-size: 15px;
  color: var(--ipb-verde-escuro, #1a3b25);
}

.secao-cabecalho {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.secao-cabecalho .titulo-secao {
  margin: 0;
}

.grafico-area {
  position: relative;
  height: 280px;
}

.grafico-rosca {
  height: 260px;
  max-width: 480px;
  margin: 0 auto;
}

.grafico {
  height: 100%;
}

.celula-presenca {
  display: flex;
  align-items: center;
  gap: 10px;
}

.celula-presenca span {
  min-width: 52px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.barra-presenca {
  flex: 1;
}

:deep(.barra-presenca.p-progressbar) {
  height: 8px;
  border-radius: 6px;
  background: var(--ipb-verde-bg, #edf5f0);
}

:deep(.barra-presenca .p-progressbar-value) {
  background: var(--ipb-verde, #234f32);
}

.apenas-impressao {
  display: none;
}

/* RF35 / RF37: quem saiu da turma aparece com a data de saída ao lado do nome. */
.tag-saida {
  margin-left: 0.5rem;
  font-size: 0.75rem;
  white-space: nowrap;
}

/* RF35: aluno sem aulas no período, traço no lugar do percentual. */
.sem-aulas {
  color: var(--p-text-muted-color);
}
</style>

<style>
@media print {
  .sidebar-ipb,
  .header-ipb,
  .footer-ipb,
  .nao-imprimir,
  .p-tablist,
  .p-paginator,
  .p-toast {
    display: none !important;
  }

  .layout,
  .corpo,
  .conteudo {
    display: block !important;
    padding: 0 !important;
    margin: 0 !important;
  }

  body {
    background: #fff !important;
  }

  .pagina-relatorios .apenas-impressao {
    display: flex !important;
  }

  .pagina-relatorios .cabecalho-impressao {
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    padding-bottom: 8px;
    margin-bottom: 10px;
    border-bottom: 1px solid #ccc;
  }

  .pagina-relatorios .card-bloco,
  .pagina-relatorios .card-indicador {
    break-inside: avoid;
    border-color: #ccc;
  }

  .pagina-relatorios canvas {
    max-width: 100% !important;
    height: auto !important;
  }

  .pagina-relatorios .grafico-area {
    height: auto !important;
    overflow: visible !important;
  }
}
</style>
