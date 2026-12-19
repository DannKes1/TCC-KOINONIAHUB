<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import CardIndicador from "../../../components/ui/CardIndicador.vue";
import BotoesExportacao from "../../../components/ui/BotoesExportacao.vue";
import ListaAulasPendentes from "../../../components/ui/ListaAulasPendentes.vue";
import CartaoItem from "../../../components/ui/CartaoItem.vue";

import { useAsync } from "../../../aplicacao/composables/useAsync";
import { usarTelaCompacta } from "../../../aplicacao/composables/usarTelaCompacta";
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
import { plural } from "../../../aplicacao/dominio/plural";

type FrequenciaVM = Awaited<ReturnType<typeof obterFrequenciaTurma>>;
type AcompanhamentoVM = Awaited<ReturnType<typeof obterPainelAcompanhamento>>;
type RankingVM = Awaited<ReturnType<typeof obterRankingFaltas>>;

const { carregando, erro, run, clearErrors } = useAsync();

const turmas = ref<DepartamentoVM[]>([]);
const turmaSelecionadaId = ref<number | null>(null);

// Período padrão: os últimos 90 dias até hoje, a mesma janela do Painel e da Minha
// frequência (revisão de usabilidade, 13/12/2026: antes eram 30 dias pelo menu e 90 pelo
// Painel, e o mesmo aluno podia aparecer crítico num e não no outro).
const HOJE = new Date();
const INICIO_PADRAO = new Date(HOJE.getFullYear(), HOJE.getMonth(), HOJE.getDate() - 90);
const FIM_PADRAO = new Date(HOJE.getFullYear(), HOJE.getMonth(), HOJE.getDate());

const dataInicio = ref<Date | null>(INICIO_PADRAO);
const dataFim = ref<Date | null>(FIM_PADRAO);

const autenticacao = usarAutenticacaoStore();
const isAdministrativo = computed(() => autenticacao.isAdministrativo);

// Revisão de usabilidade (13/12/2026): no celular as tabelas viram cartões. A tabela
// continua montada (escondida), porque o CSV é gerado por ela.
const compacta = usarTelaCompacta();

// Ajuste de 14/12/2026: no Acompanhamento o Buscar fecha o formulário. No computador fica no
// fim da linha dos critérios, na coluna depois de "Até"; no celular, depois da frase da regra,
// na largura toda. Nas outras abas continua no fim da linha de Turma, De e Até.
const buscarNosCriterios = computed(() => abaAtiva.value === "acompanhamento");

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

const comoCalculadoAberto = ref(false);

// Corretiva G5: a regra aplicada, com os valores digitados, fica escrita nos filtros.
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

// Sem aula Consolidada no período não há percentual: o traço, nunca 0%.
function percentualOuTraco(v: number | null | undefined, totalAulas: number | null | undefined): string {
  return Number(totalAulas ?? 0) === 0 ? "—" : formatarPercentual(v);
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
    labels: ["Críticos", "Em atenção", "Regulares"],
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

// Revisão de usabilidade (13/12/2026): sem nenhuma aula Consolidada no período, a tela não
// afirma o que não sabe (antes, gráfico 100% "Regulares" e mensagem verde de que ninguém
// estava em atenção). Mostra uma mensagem neutra, e a lista de pendentes continua.
const MENSAGEM_SEM_AULAS =
  "Ainda não há aulas Consolidadas neste período. Os números aparecem depois que a chamada for fechada.";
const frequenciaSemAulas = computed(() => !!frequencia.value && Number(frequencia.value.totalAulas) === 0);
const acompanhamentoSemAulas = computed(
  () => !!acompanhamento.value && Number(acompanhamento.value.totalAulas) === 0,
);

const tituloRanking = computed(() => {
  const n = itensRankingOrdenados.value.length;
  return n === 1 ? "O aluno com mais faltas no período" : `Os ${n} alunos com mais faltas no período`;
});

// Resumo do dia: as três contagens de aula numa linha só (RNF 38.4 continua atendido).
const textoAulasDoDia = computed(() => {
  const r = resumo.value;
  if (!r) return "";
  return [
    plural(r.totalAulasConsolidadas, "Consolidada", "Consolidadas"),
    plural(r.totalAulasNaoRealizadas, "Não realizada", "Não realizadas"),
    plural(r.totalAulasPendentes, "pendente de fechamento", "pendentes de fechamento"),
  ].join(" · ");
});

// Turma sem aula Consolidada na data: os números mostram o traço, não zeros.
function semAulaConsolidada(t: { aulasConsolidadas: number }): boolean {
  return Number(t.aulasConsolidadas) === 0;
}

function numeroOuTraco(valor: number, t: { aulasConsolidadas: number }): string {
  return semAulaConsolidada(t) ? "—" : String(valor);
}

// Há resultado na aba aberta: a barra com Imprimir aparece (só para a gestão). Ajuste de
// 14/12/2026: sem aula Consolidada no período (ou na data), não há o que imprimir.
const temResultado = computed(() => {
  if (abaAtiva.value === "resumo") return !!resumo.value && Number(resumo.value.totalAulasConsolidadas) > 0;
  if (abaAtiva.value === "acompanhamento") return !!acompanhamento.value && !acompanhamentoSemAulas.value;
  if (abaAtiva.value === "ranking") {
    return !!ranking.value && ranking.value.itens.some((i: any) => Number(i.totalAulas ?? 0) > 0);
  }
  return !!frequencia.value && !frequenciaSemAulas.value;
});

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
    <PageHeader titulo="Relatórios EBD" />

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

    <!-- Revisão de usabilidade (13/12/2026): primeiro o relatório (as abas), depois os
         campos dele e o Buscar no fim, perto dos campos; o resultado vem depois. No
         celular as abas ficam em grade de duas colunas e nenhuma é cortada. -->
    <Tabs v-model:value="abaAtiva" class="relatorios-abas">
      <TabList class="nao-imprimir">
        <Tab value="frequencia">Frequência da turma</Tab>
        <Tab value="acompanhamento">Acompanhamento</Tab>
        <Tab value="ranking">Ranking de faltas</Tab>
        <Tab v-if="isAdministrativo" value="resumo">Resumo do dia</Tab>
      </TabList>

      <div
        class="filtros-relatorios nao-imprimir"
        :class="{ 'filtros-em-grade': abaAtiva === 'acompanhamento' }"
      >
        <template v-if="abaAtiva !== 'resumo'">
          <div class="filtro-campo filtro-turma">
            <label id="relatorio-filtro-turma-rotulo" for="relatorio-filtro-turma">Turma</label>
            <Dropdown
              v-model="turmaSelecionadaId"
              :options="turmas"
              optionLabel="nome"
              optionValue="id"
              placeholder="Selecione..."
              :filter="turmas.length > 10"
              labelId="relatorio-filtro-turma"
              ariaLabelledby="relatorio-filtro-turma-rotulo"
              data-testid="relatorio-turma"
            />
          </div>

          <div class="filtro-campo">
            <label for="relatorio-filtro-data-inicio">De</label>
            <Calendar v-model="dataInicio" dateFormat="dd/mm/yy" showIcon inputId="relatorio-filtro-data-inicio" />
          </div>

          <div class="filtro-campo">
            <label for="relatorio-filtro-data-fim">Até</label>
            <Calendar v-model="dataFim" dateFormat="dd/mm/yy" showIcon inputId="relatorio-filtro-data-fim" />
          </div>
        </template>

        <div v-if="abaAtiva === 'resumo'" class="filtro-campo">
          <label for="relatorio-filtro-data-resumo">Data</label>
          <Calendar v-model="dataResumo" dateFormat="dd/mm/yy" showIcon inputId="relatorio-filtro-data-resumo" />
        </div>

        <div v-if="abaAtiva === 'ranking'" class="filtro-campo">
          <label for="relatorio-filtro-top-ranking">Quantos alunos mostrar</label>
          <InputNumber v-model="topRanking" :min="1" :max="100" inputId="relatorio-filtro-top-ranking" />
        </div>

        <!-- No Acompanhamento, no computador, o Buscar vai para o fim da linha dos critérios. -->
        <div v-if="!buscarNosCriterios" class="filtro-buscar">
          <Button
            label="Buscar"
            icon="pi pi-search"
            :loading="carregando"
            :disabled="!podeBuscar"
            data-testid="relatorio-buscar"
            @click="buscar"
          />
        </div>
      </div>

      <!-- RF36: os três critérios do Acompanhamento ficam sempre à vista, numa linha própria
           abaixo dos filtros, com a regra em uso embaixo (ajuste de 14/12/2026: antes ficavam
           recolhidos atrás de "Alterar" e, abertos, empurravam Turma, De e Até para baixo). -->
      <!-- Ajuste visual de 14/12/2026: os critérios ganham o título "Critérios de alerta" e
           ficam nas mesmas colunas de Turma, De e Até, com o Buscar na coluna seguinte; a frase
           da regra fica só sob os três campos. No celular, o Buscar vem por último. -->
      <section
        v-if="abaAtiva === 'acompanhamento'"
        class="criterios-linha"
        aria-labelledby="relatorio-criterios-titulo"
        data-testid="relatorio-criterios"
      >
        <h3 id="relatorio-criterios-titulo" class="criterios-titulo nao-imprimir">Critérios de alerta</h3>
        <div class="criterios-campos filtros-em-grade nao-imprimir">
          <div class="filtro-campo">
            <label for="relatorio-filtro-limiar-atencao" data-testid="relatorio-limiar-atencao-rotulo">Atenção: frequência até</label>
            <InputNumber v-model="limiarAtencao" :min="0" :max="100" suffix="%" inputId="relatorio-filtro-limiar-atencao" />
          </div>
          <div class="filtro-campo">
            <label for="relatorio-filtro-limiar-critico" data-testid="relatorio-limiar-critico-rotulo">Crítico: frequência até</label>
            <InputNumber v-model="limiarCritico" :min="0" :max="100" suffix="%" inputId="relatorio-filtro-limiar-critico" />
          </div>
          <div class="filtro-campo">
            <label for="relatorio-filtro-faltas-seguidas" data-testid="relatorio-faltas-seguidas-rotulo">Crítico: faltas seguidas</label>
            <InputNumber
              v-model="faltasConsecutivasCritico"
              :min="1"
              :max="50"
              suffix=" ou mais"
              inputId="relatorio-filtro-faltas-seguidas"
            />
          </div>
          <div v-if="buscarNosCriterios && !compacta" class="filtro-buscar">
            <Button
              label="Buscar"
              icon="pi pi-search"
              :loading="carregando"
              :disabled="!podeBuscar"
              data-testid="relatorio-buscar"
              @click="buscar"
            />
          </div>
        </div>
        <p class="criterios-regra" data-testid="relatorio-acompanhamento-regra">{{ regraAcompanhamento }}</p>
        <div v-if="buscarNosCriterios && compacta" class="filtro-buscar">
          <Button
            label="Buscar"
            icon="pi pi-search"
            :loading="carregando"
            :disabled="!podeBuscar"
            data-testid="relatorio-buscar"
            @click="buscar"
          />
        </div>
      </section>

      <LoadingOverlay :loading="carregando" texto="Gerando relatório...">
        <TabPanels>
          <TabPanel value="frequencia">
            <div v-if="frequencia" class="conteudo-relatorio">
              <div class="linha-indicadores">
                <CardIndicador rotulo="Aulas Consolidadas" :valor="frequencia.totalAulas" icone="pi pi-calendar" data-testid="relatorio-total-aulas" />
                <CardIndicador rotulo="Alunos" :valor="frequencia.totalAlunos" icone="pi pi-users" />
                <CardIndicador rotulo="Presenças" :valor="frequencia.totalPresentes" icone="pi pi-check-circle" tom="sucesso" data-testid="relatorio-total-presentes" />
                <CardIndicador
                  rotulo="Frequência geral"
                  :valor="percentualOuTraco(frequencia.percentualPresencaGeral, frequencia.totalAulas)"
                  icone="pi pi-chart-line"
                  data-testid="relatorio-frequencia-geral"
                />
              </div>

              <ListaAulasPendentes :aulas="frequencia.aulasPendentes" />

              <InlineMessage v-if="frequenciaSemAulas" :texto="MENSAGEM_SEM_AULAS" tipo="info" data-testid="relatorio-sem-aulas" />

              <template v-else>
                <div v-if="frequencia.aulas.length" class="card-bloco">
                  <h3 class="titulo-secao">Evolução da presença por aula</h3>
                  <div class="grafico-area">
                    <Chart type="line" class="grafico" :data="dadosGraficoAulas" :options="opcoesGraficoAulas" />
                  </div>
                </div>

                <div class="card-bloco">
                  <div class="secao-cabecalho">
                    <h3 class="titulo-secao">Alunos</h3>
                    <BotoesExportacao @csv="exportarCsv(tabelaAlunosRef)" />
                  </div>
                  <div v-if="compacta" class="lista-cartoes" data-testid="frequencia-alunos-cartoes">
                    <CartaoItem v-for="a in alunosFrequencia" :key="a.matriculaId" :titulo="a.nomeAluno">
                      <template #chips>
                        <span class="chip-numero">{{ percentualOuTraco(a.percentualPresenca, a.totalAulas) }}</span>
                      </template>
                      <!-- Ajuste de 14/12/2026: "Saiu em" na linha de baixo (ao lado do nome, o
                           nome ficava com uma palavra por linha). -->
                      <template #meta>
                        <div v-if="textoSaida(a)" class="cartao-saida">
                          <Tag severity="secondary" :value="textoSaida(a) ?? ''" data-testid="frequencia-cartao-saida" />
                        </div>
                        {{ plural(a.presentes, "presença", "presenças") }} · {{ plural(a.ausentesMarcados, "falta", "faltas") }}
                      </template>
                    </CartaoItem>
                  </div>
                  <DataTable
                    v-show="!compacta"
                    ref="tabelaAlunosRef"
                    :value="alunosFrequencia"
                    paginator
                    :rows="10"
                    :alwaysShowPaginator="false"
                    rowHover
                    dataKey="matriculaId"
                    responsiveLayout="scroll"
                    :exportFilename="nomeArquivo('frequencia-alunos')"
                  >
                    <template #empty>Nenhum aluno com aula Consolidada no período.</template>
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
                    <Column field="presentes" header="Presenças" style="width: 120px" sortable />
                    <Column field="ausentesMarcados" header="Faltas" style="width: 110px" sortable />
                    <Column field="percentualPresenca" header="Frequência" style="width: 220px" sortable :exportable="false">
                      <template #body="{ data }">
                        <span
                          v-if="semAulasNoPeriodo(data)"
                          class="sem-aulas"
                          title="Sem aulas no período"
                          data-testid="frequencia-aluno-sem-aulas"
                          >—</span
                        >
                        <div v-else class="celula-presenca">
                          <ProgressBar class="barra-presenca" :value="Number(data.percentualPresenca ?? 0)" :showValue="false" />
                          <span>{{ formatarPercentual(data.percentualPresenca) }}</span>
                        </div>
                      </template>
                    </Column>
                    <!-- Só no CSV: o percentual como na tela, com o traço de quem não teve aula. -->
                    <Column field="percentualCsv" header="Frequência" hidden />
                  </DataTable>
                </div>

                <div class="card-bloco" data-testid="relatorio-frequencia-aulas">
                  <div class="secao-cabecalho">
                    <h3 class="titulo-secao">Aulas</h3>
                    <BotoesExportacao @csv="exportarCsv(tabelaAulasRef)" />
                  </div>
                  <div v-if="compacta" class="lista-cartoes">
                    <CartaoItem v-for="a in frequencia.aulas" :key="a.aulaId" :titulo="formatarData(a.data)">
                      <template #chips><span class="chip-numero">{{ formatarPercentual(a.percentualPresenca) }}</span></template>
                      <template #meta>
                        <span v-if="a.tema">{{ a.tema }}<br /></span>
                        {{ plural(a.presentes, "presente", "presentes") }} · {{ plural(a.ausentesMarcados, "ausente", "ausentes") }}
                      </template>
                    </CartaoItem>
                  </div>
                  <DataTable
                    v-show="!compacta"
                    ref="tabelaAulasRef"
                    :value="frequencia.aulas"
                    paginator
                    :rows="10"
                    :alwaysShowPaginator="false"
                    rowHover
                    dataKey="aulaId"
                    responsiveLayout="scroll"
                    :exportFilename="nomeArquivo('frequencia-aulas')"
                  >
                    <template #empty>Nenhuma aula Consolidada no período.</template>
                    <Column field="data" header="Data" style="width: 120px" sortable>
                      <template #body="{ data }">{{ formatarData(data.data) }}</template>
                    </Column>
                    <Column field="tema" header="Tema" />
                    <Column field="presentes" header="Presentes" style="width: 120px" sortable />
                    <Column field="ausentesMarcados" header="Ausentes" style="width: 110px" sortable />
                    <Column field="percentualPresenca" header="Frequência" style="width: 130px" sortable>
                      <template #body="{ data }">{{ formatarPercentual(data.percentualPresenca) }}</template>
                    </Column>
                  </DataTable>
                </div>
              </template>
            </div>

            <InlineMessage v-else texto="Selecione uma turma para gerar o relatório de frequência." tipo="info" />
          </TabPanel>

          <TabPanel value="acompanhamento">
            <!-- Uma frase do que o relatório mostra; o cálculo fica em "Como é calculado",
                 que abre no lugar e sai sempre na impressão. -->
            <div v-if="abaAtiva === 'acompanhamento'" class="descricao-acompanhamento">
              <p data-testid="relatorio-acompanhamento-descricao">
                Mostra os alunos em Atenção ou Crítico no período. Só contam as aulas Consolidadas.
              </p>
              <button
                type="button"
                class="botao-texto nao-imprimir"
                :aria-expanded="comoCalculadoAberto"
                aria-controls="relatorio-como-calculado"
                data-testid="relatorio-como-calculado-botao"
                @click="comoCalculadoAberto = !comoCalculadoAberto"
              >
                {{ comoCalculadoAberto ? "Fechar como é calculado ▴" : "Como é calculado ▸" }}
              </button>
              <p v-show="comoCalculadoAberto" id="relatorio-como-calculado" class="como-calculado" data-testid="relatorio-como-calculado">
                Frequência: presenças divididas pelas aulas Consolidadas em que o aluno tem chamada. Faltas seguidas:
                contadas da aula mais recente para trás, até a última presença.
              </p>
            </div>
            <div v-if="acompanhamento" class="conteudo-relatorio">
              <ListaAulasPendentes :aulas="acompanhamento.aulasPendentes" />

              <InlineMessage v-if="acompanhamentoSemAulas" :texto="MENSAGEM_SEM_AULAS" tipo="info" data-testid="relatorio-sem-aulas" />

              <template v-else>
                <div class="linha-indicadores">
                  <CardIndicador rotulo="Críticos" :valor="acompanhamento.totalCritico" icone="pi pi-exclamation-triangle" tom="perigo" />
                  <CardIndicador rotulo="Em atenção" :valor="acompanhamento.totalAtencao" icone="pi pi-flag" tom="alerta" />
                </div>
                <p class="linha-resumo" data-testid="relatorio-acompanhamento-base">
                  {{ plural(acompanhamento.totalAlunos, "aluno analisado", "alunos analisados") }} em
                  {{ plural(acompanhamento.totalAulas, "aula Consolidada", "aulas Consolidadas") }}.
                </p>

                <div class="acompanhamento-resultado">
                  <InlineMessage
                    v-if="acompanhamento.alunos.length === 0"
                    texto="Nenhum aluno em Atenção ou Crítico no período."
                    tipo="sucesso"
                  />

                  <div v-else class="card-bloco bloco-tabela-acompanhamento">
                    <div class="secao-cabecalho">
                      <h3 class="titulo-secao">Alunos a acompanhar</h3>
                      <BotoesExportacao @csv="exportarCsv(tabelaAcompanhamentoRef)" />
                    </div>
                    <div v-if="compacta" class="lista-cartoes" data-testid="acompanhamento-cartoes">
                      <CartaoItem v-for="a in acompanhamento.alunos" :key="a.matriculaId" :titulo="a.nomeAluno">
                        <template #chips><Tag :severity="corClassificacao(a.classificacao)" :value="rotuloClassificacao(a.classificacao)" /></template>
                        <template #meta>
                          {{ formatarPercentual(a.percentualPresenca) }} · {{ plural(a.faltasConsecutivas, "falta seguida", "faltas seguidas") }} ·
                          última presença {{ formatarData(a.dataUltimaPresenca) }}
                          <span v-if="textoMotivos(a.motivos)"><br />{{ textoMotivos(a.motivos) }}</span>
                        </template>
                      </CartaoItem>
                    </div>
                    <DataTable
                      v-show="!compacta"
                      ref="tabelaAcompanhamentoRef"
                      :value="acompanhamento.alunos"
                      paginator
                      :rows="10"
                      :alwaysShowPaginator="false"
                      rowHover
                      dataKey="matriculaId"
                      responsiveLayout="scroll"
                      :exportFilename="nomeArquivo('acompanhamento')"
                    >
                      <Column field="nomeAluno" header="Aluno" sortable />
                      <Column field="classificacao" header="Situação" style="width: 120px" sortable>
                        <template #body="{ data }">
                          <Tag :severity="corClassificacao(data.classificacao)" :value="rotuloClassificacao(data.classificacao)" />
                        </template>
                      </Column>
                      <Column field="percentualPresenca" header="Frequência" style="width: 120px" sortable>
                        <template #body="{ data }">{{ formatarPercentual(data.percentualPresenca) }}</template>
                      </Column>
                      <Column field="faltasConsecutivas" header="Faltas seguidas" style="width: 140px" sortable />
                      <Column field="dataUltimaPresenca" header="Última presença" style="width: 140px" sortable>
                        <template #body="{ data }">{{ formatarData(data.dataUltimaPresenca) }}</template>
                      </Column>
                      <Column field="motivos" header="Motivos">
                        <template #body="{ data }">{{ textoMotivos(data.motivos) }}</template>
                      </Column>
                    </DataTable>
                  </div>

                  <div v-if="dadosGraficoSituacao && acompanhamento.totalAlunos > 0" class="card-bloco bloco-rosca">
                    <h3 class="titulo-secao">Distribuição da turma</h3>
                    <div class="grafico-area grafico-rosca">
                      <Chart type="doughnut" class="grafico" :data="dadosGraficoSituacao" :options="opcoesGraficoSituacao" />
                    </div>
                  </div>
                </div>
              </template>
            </div>

            <InlineMessage v-else texto="Selecione uma turma para gerar o painel de acompanhamento." tipo="info" />
          </TabPanel>

          <TabPanel v-if="isAdministrativo" value="resumo">
            <div v-if="resumo" class="conteudo-relatorio">
              <div class="linha-indicadores">
                <CardIndicador rotulo="Presentes" :valor="resumo.totalPresentes" icone="pi pi-check-circle" />
                <CardIndicador rotulo="Ausentes" :valor="resumo.totalAusentes" icone="pi pi-times-circle" />
                <CardIndicador rotulo="Visitantes" :valor="resumo.totalVisitantes" icone="pi pi-user-plus" />
                <CardIndicador rotulo="Total geral" :valor="resumo.totalPresentes + resumo.totalVisitantes" icone="pi pi-users" />
              </div>

              <p class="linha-resumo" data-testid="resumo-aulas-do-dia">
                <strong>Aulas do dia:</strong> {{ textoAulasDoDia }}. Só aulas Consolidadas entram nos totais.
              </p>

              <InlineMessage
                v-if="!resumo.turmas.some((t) => t.temChamada)"
                texto="Nenhuma aula Consolidada nesta data."
                tipo="aviso"
              />

              <div class="card-bloco">
                <div class="secao-cabecalho">
                  <h3 class="titulo-secao">Por turma</h3>
                  <BotoesExportacao @csv="exportarCsv(tabelaResumoRef)" />
                </div>
                <div v-if="compacta" class="lista-cartoes" data-testid="resumo-cartoes">
                  <CartaoItem v-for="t in resumo.turmas" :key="t.departamentoId" :titulo="t.nome">
                    <template #chips>
                      <Tag v-if="t.aulasConsolidadas > 0" :value="plural(t.aulasConsolidadas, 'Consolidada', 'Consolidadas')" severity="success" />
                      <Tag v-if="t.aulasNaoRealizadas > 0" :value="plural(t.aulasNaoRealizadas, 'Não realizada', 'Não realizadas')" severity="secondary" />
                      <Tag
                        v-if="t.aulasEmAberto > 0"
                        :value="t.pendenteFechamento ? plural(t.aulasEmAberto, 'pendente', 'pendentes') : plural(t.aulasEmAberto, 'em aberto', 'em aberto')"
                        :severity="t.pendenteFechamento ? 'warn' : 'info'"
                      />
                      <Tag v-if="t.aulasConsolidadas + t.aulasNaoRealizadas + t.aulasEmAberto === 0" value="Sem aula" severity="secondary" />
                    </template>
                    <template #meta>
                      <template v-if="semAulaConsolidada(t)">Sem aula Consolidada</template>
                      <template v-else>
                        {{ plural(t.presentes, "presente", "presentes") }} · {{ plural(t.ausentes, "ausente", "ausentes") }} ·
                        {{ plural(t.visitantes, "visitante", "visitantes") }}
                      </template>
                    </template>
                  </CartaoItem>
                </div>
                <DataTable
                  v-show="!compacta"
                  ref="tabelaResumoRef"
                  :value="resumo.turmas"
                  stripedRows
                  exportFilename="resumo-do-dia"
                  responsiveLayout="scroll"
                >
                  <Column field="nome" header="Turma" style="min-width: 200px" />
                  <Column header="Situação das aulas" style="min-width: 220px" :exportable="false">
                    <template #body="{ data }">
                      <div style="display: flex; gap: 6px; flex-wrap: wrap">
                        <Tag v-if="data.aulasConsolidadas > 0" :value="plural(data.aulasConsolidadas, 'Consolidada', 'Consolidadas')" severity="success" />
                        <Tag v-if="data.aulasNaoRealizadas > 0" :value="plural(data.aulasNaoRealizadas, 'Não realizada', 'Não realizadas')" severity="secondary" />
                        <Tag
                          v-if="data.aulasEmAberto > 0"
                          :value="
                            data.pendenteFechamento
                              ? plural(data.aulasEmAberto, 'pendente de fechamento', 'pendentes de fechamento')
                              : plural(data.aulasEmAberto, 'em aberto', 'em aberto')
                          "
                          :severity="data.pendenteFechamento ? 'warn' : 'info'"
                        />
                        <span v-if="data.aulasConsolidadas + data.aulasNaoRealizadas + data.aulasEmAberto === 0" style="opacity: 0.7">Sem aula</span>
                      </div>
                    </template>
                  </Column>
                  <!-- Só no CSV: as contagens de aula, que na tela já estão nas etiquetas. -->
                  <Column field="aulasConsolidadas" header="Consolidadas" hidden />
                  <Column field="aulasNaoRealizadas" header="Não realizadas" hidden />
                  <Column field="aulasEmAberto" header="Em aberto" hidden />
                  <Column field="presentes" header="Presentes" style="width: 110px" headerClass="col-num" bodyClass="col-num">
                    <template #body="{ data }">{{ numeroOuTraco(data.presentes, data) }}</template>
                  </Column>
                  <Column field="ausentes" header="Ausentes" style="width: 110px" headerClass="col-num" bodyClass="col-num">
                    <template #body="{ data }">{{ numeroOuTraco(data.ausentes, data) }}</template>
                  </Column>
                  <Column field="visitantes" header="Visitantes" style="width: 110px" headerClass="col-num" bodyClass="col-num">
                    <template #body="{ data }">{{ numeroOuTraco(data.visitantes, data) }}</template>
                  </Column>

                  <ColumnGroup type="footer">
                    <Row>
                      <Column footer="Total geral" :colspan="2" />
                      <Column :footer="String(resumo.totalPresentes)" footerClass="col-num" />
                      <Column :footer="String(resumo.totalAusentes)" footerClass="col-num" />
                      <Column :footer="String(resumo.totalVisitantes)" footerClass="col-num" />
                    </Row>
                  </ColumnGroup>
                </DataTable>
              </div>

              <ListaAulasPendentes :aulas="resumo.aulasPendentes" mostrarTurma />
              <ListaAulasPendentes :aulas="resumo.aulasNaoRealizadas" tipo="nao-realizadas" mostrarTurma />
            </div>

            <InlineMessage v-else texto="Escolha a data e use Buscar." tipo="info" />
          </TabPanel>

          <TabPanel value="ranking">
            <div v-if="ranking" class="conteudo-relatorio">
              <ListaAulasPendentes :aulas="ranking.aulasPendentes" />

              <InlineMessage v-if="ranking.itens.length === 0" texto="Nenhuma falta em aulas Consolidadas no período." tipo="sucesso" />

              <template v-else>
                <div class="card-bloco">
                  <h3 class="titulo-secao">{{ tituloRanking }}</h3>
                  <div class="grafico-area" :style="{ height: alturaGraficoRanking }">
                    <Chart type="bar" class="grafico" :data="dadosGraficoRanking" :options="opcoesGraficoRanking" />
                  </div>
                </div>

                <div class="card-bloco">
                  <div class="secao-cabecalho">
                    <h3 class="titulo-secao">Alunos</h3>
                    <BotoesExportacao @csv="exportarCsv(tabelaRankingRef)" />
                  </div>
                  <div v-if="compacta" class="lista-cartoes" data-testid="ranking-cartoes">
                    <CartaoItem v-for="(i, indice) in itensRankingOrdenados" :key="i.matriculaId" :titulo="`${indice + 1}º ${i.nomeAluno}`">
                      <template #meta>
                        <div v-if="textoSaida(i)" class="cartao-saida">
                          <Tag severity="secondary" :value="textoSaida(i) ?? ''" data-testid="ranking-cartao-saida" />
                        </div>
                        {{ plural(i.faltasTotais, "falta", "faltas") }} em {{ plural(i.totalAulas, "aula", "aulas") }} ·
                        {{ formatarPercentual(i.percentualPresenca) }} de frequência
                      </template>
                    </CartaoItem>
                  </div>
                  <DataTable
                    v-show="!compacta"
                    ref="tabelaRankingRef"
                    :value="itensRankingOrdenados"
                    paginator
                    :rows="10"
                    :alwaysShowPaginator="false"
                    rowHover
                    dataKey="matriculaId"
                    responsiveLayout="scroll"
                    :exportFilename="nomeArquivo('ranking-faltas')"
                  >
                    <Column header="#" style="width: 70px" :exportable="false">
                      <template #body="{ index }">{{ index + 1 }}</template>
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
                    <Column field="faltasTotais" header="Faltas" style="width: 110px" sortable />
                    <Column field="presentes" header="Presenças" style="width: 120px" sortable />
                    <Column field="totalAulas" header="Aulas" style="width: 100px" sortable />
                    <Column field="percentualPresenca" header="Frequência" style="width: 220px" sortable>
                      <template #body="{ data }">
                        <div class="celula-presenca">
                          <ProgressBar class="barra-presenca" :value="Number(data.percentualPresenca ?? 0)" :showValue="false" />
                          <span>{{ formatarPercentual(data.percentualPresenca) }}</span>
                        </div>
                      </template>
                    </Column>
                  </DataTable>
                </div>
              </template>
            </div>

            <InlineMessage v-else texto="Selecione uma turma para gerar o ranking de faltas." tipo="info" />
          </TabPanel>
        </TabPanels>

        <!-- Imprimir junto do resultado, só para a gestão (RNFs 35.4, 36.4, 37.4 e 38.5). -->
        <div v-if="temResultado" class="barra-resultado nao-imprimir">
          <BotoesExportacao :csv="false" imprimir :desabilitado="carregando" @imprimir="imprimir" />
        </div>
      </LoadingOverlay>
    </Tabs>
  </div>
</template>

<style scoped>
/* Abas, filtros e resultado numa coluna, com o espaço do .page-container. */
.relatorios-abas {
  display: flex;
  flex-direction: column;
  gap: 14px;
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

/* Critérios do Acompanhamento: título de grupo, os três campos nas mesmas colunas de Turma,
   De e Até (15rem cada, o Buscar na coluna seguinte, pela base) e a frase da regra só sob os
   três campos. A grade vale só no Acompanhamento: o Ranking tem cinco itens na linha. */
.filtros-relatorios.filtros-em-grade,
.criterios-campos.filtros-em-grade {
  display: grid;
  grid-template-columns: repeat(3, 15rem) auto;
  align-items: end;
  gap: 12px;
}

.filtros-em-grade .filtro-campo,
.filtros-em-grade .filtro-turma {
  min-width: 0;
}

.filtros-em-grade .filtro-campo :deep(.p-select),
.filtros-em-grade .filtro-campo :deep(.p-datepicker),
.filtros-em-grade .filtro-campo :deep(.p-inputnumber),
.filtros-em-grade .filtro-campo :deep(.p-inputnumber-input) {
  width: 100%;
  min-width: 0;
}

.filtros-em-grade .filtro-buscar {
  justify-self: start;
}

.criterios-linha {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 4px;
}

.criterios-titulo {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: #222;
}

.criterios-linha .criterios-regra {
  max-width: calc(45rem + 24px);
}

/* Telas médias (769 a 1199 px): três colunas que encolhem, e o Buscar desce para a linha de
   baixo, na primeira coluna. */
@media (min-width: 769px) and (max-width: 1199px) {
  .filtros-relatorios.filtros-em-grade,
  .criterios-campos.filtros-em-grade {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.criterios-regra {
  margin: 0;
  font-size: 14px;
  line-height: 1.45;
  color: var(--ipb-cinza, #4d4d4d);
}

.filtro-buscar :deep(.p-button) {
  min-height: 40px;
}

.descricao-acompanhamento {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  margin: 0 0 14px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--ipb-cinza, #4d4d4d);
  overflow-wrap: anywhere;
}

.descricao-acompanhamento p {
  margin: 0;
  max-width: 75ch;
}

.botao-texto {
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-weight: 600;
  color: var(--ipb-verde, #234f32);
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.linha-resumo {
  margin: 0;
  font-size: 15px;
  color: var(--ipb-cinza, #4d4d4d);
}

.conteudo-relatorio {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* Cartões de números em grade: colunas alinhadas, dois por linha no celular. */
.linha-indicadores {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 260px));
  gap: 12px;
}

.linha-indicadores :deep(.card-indicador) {
  min-width: 0;
}

.acompanhamento-resultado {
  display: flex;
  flex-direction: column;
  gap: 14px;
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
  margin-bottom: 10px;
}

.secao-cabecalho .titulo-secao {
  margin: 0;
}

.grafico-area {
  position: relative;
  height: 280px;
}

.grafico-rosca {
  height: 240px;
  max-width: 420px;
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

/* Números da tabela do Resumo do dia alinhados à direita. */
:deep(.col-num) {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

:deep(th.col-num .p-datatable-column-header-content) {
  justify-content: flex-end;
}

.chip-numero {
  padding: 3px 9px;
  border-radius: 6px;
  background: #eef2ef;
  color: #334a3b;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}

.barra-resultado {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

.apenas-impressao {
  display: none;
}

/* RF35 / RF37: quem saiu da turma aparece com a data de saída ao lado do nome. */
.cartao-saida {
  margin-bottom: 4px;
}

.tag-saida {
  margin-left: 0.5rem;
  font-size: 0.75rem;
  white-space: nowrap;
}

/* RF35: aluno sem aulas no período, traço no lugar do percentual. */
.sem-aulas {
  color: var(--p-text-muted-color);
}

/* Computador largo: no Acompanhamento, a lista à esquerda e o gráfico à direita. Abaixo de
   1600 px o gráfico fica embaixo da lista (18/12/2026: a 1366 px, com o gráfico ao lado, a
   tabela tinha 619 px para 688 de conteúdo e a coluna Motivos ficava escondida, rolando). */
@media (min-width: 1600px) {
  .acompanhamento-resultado {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    align-items: start;
  }
}

/* Celular: abas em grade de duas colunas (nenhuma cortada, a ativa sempre visível),
   filtros em grade (Turma na linha toda, as datas lado a lado) e Buscar na largura toda. */
@media (max-width: 768px) {
  .relatorios-abas :deep(.p-tablist-tab-list) {
    flex-wrap: wrap;
    border: 1px solid var(--ipb-cinza-borda, #e2e2e2);
    border-radius: 10px;
    overflow: hidden;
    background: var(--ipb-branco, #fff);
  }

  .relatorios-abas :deep(.p-tab) {
    flex: 1 1 50%;
    min-height: 44px;
    white-space: normal;
    text-align: center;
    justify-content: center;
    border-bottom: 1px solid var(--ipb-cinza-borda, #e2e2e2);
  }

  .relatorios-abas :deep(.p-tab-active) {
    background: var(--ipb-verde-bg, #edf5f0);
    box-shadow: inset 0 -3px 0 var(--ipb-verde, #234f32);
    color: var(--ipb-verde-escuro, #1a3b25);
    font-weight: 700;
  }

  .relatorios-abas :deep(.p-tablist-active-bar),
  .relatorios-abas :deep(.p-tablist-prev-button),
  .relatorios-abas :deep(.p-tablist-next-button) {
    display: none;
  }

  .filtros-relatorios {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .filtro-campo {
    min-width: 0;
  }

  .filtro-turma,
  .filtro-buscar {
    grid-column: 1 / -1;
  }

  .filtro-campo :deep(.p-select),
  .filtro-campo :deep(.p-datepicker),
  .filtro-campo :deep(.p-inputnumber),
  .filtro-campo :deep(.p-inputnumber-input) {
    width: 100%;
    min-width: 0;
  }

  .filtro-buscar :deep(.p-button) {
    width: 100%;
    min-height: 44px;
  }

  /* Dois critérios lado a lado e o terceiro embaixo, como as datas. */
  /* Dois critérios lado a lado e o terceiro embaixo, como as datas; o Buscar vem por último,
     depois da frase da regra. */
  .criterios-campos,
  .filtros-relatorios.filtros-em-grade,
  .criterios-campos.filtros-em-grade {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .criterios-linha .criterios-regra {
    max-width: none;
  }

  .linha-indicadores {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .grafico-rosca {
    height: 200px;
  }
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

  .pagina-relatorios .como-calculado,
  .pagina-relatorios .regra-impressao {
    display: block !important;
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

  /* Ajuste de 14/12/2026: no Acompanhamento impresso, uma coluna só, a tabela na largura
     toda e o gráfico depois dela. A tabela pode quebrar de página (com "não quebrar", o
     bloco inteiro pulava para a página seguinte e deixava meia página em branco), e as
     colunas não cortam Motivos. */
  .pagina-relatorios .acompanhamento-resultado {
    display: flex !important;
    flex-direction: column !important;
  }

  .pagina-relatorios .bloco-tabela-acompanhamento {
    break-inside: auto;
  }

  .pagina-relatorios .p-datatable-table-container {
    overflow: visible !important;
  }

  .pagina-relatorios .p-datatable-table {
    width: 100% !important;
    min-width: 0 !important;
    table-layout: auto !important;
  }

  .pagina-relatorios .p-datatable-thead > tr > th,
  .pagina-relatorios .p-datatable-tbody > tr > td {
    width: auto !important;
    white-space: normal !important;
    overflow-wrap: anywhere;
  }

  .pagina-relatorios .p-datatable-tbody > tr {
    break-inside: avoid;
  }
}
</style>
