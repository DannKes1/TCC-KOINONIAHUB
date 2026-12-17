<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import CardIndicador from "../../../components/ui/CardIndicador.vue";
import ListaAulasPendentes from "../../../components/ui/ListaAulasPendentes.vue";
import CartaoItem from "../../../components/ui/CartaoItem.vue";

import { useAsync } from "../../../aplicacao/composables/useAsync";
import { plural } from "../../../aplicacao/dominio/plural";
import { usarTelaCompacta } from "../../../aplicacao/composables/usarTelaCompacta";
import { voltarDaMinhaFrequencia } from "../../../aplicacao/rotas/origemNavegacao";

import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Tag from "primevue/tag";
import ProgressBar from "primevue/progressbar";

import { formatarFrequencia, frequenciaDaTurma } from "../../../aplicacao/dominio/painelAluno";
import {
  obterMinhaFrequencia,
  type MinhaFrequenciaTurmaVM,
} from "../../../aplicacao/servicos/meusDadosServico";

const route = useRoute();
const { carregando, erro, run } = useAsync();

// Etapa 6.4-B: histórico em cartões no celular; tabela no desktop.
const compacta = usarTelaCompacta();

const departamentoId = computed(() => Number(route.params.departamentoId));
const dados = ref<MinhaFrequenciaTurmaVM | null>(null);

function formatarData(valor?: string | null) {
  if (!valor) return "-";
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("pt-BR");
}

function corSituacao(s: string): "success" | "danger" | "secondary" {
  if (s === "Presente") return "success";
  if (s === "Ausente") return "danger";
  return "secondary";
}

/** Aulas em que a chamada foi lançada (base do percentual). */
const aulasComChamada = computed(() => {
  if (!dados.value) return 0;
  return Number(dados.value.presentes) + Number(dados.value.ausentesMarcados);
});

const percentual = computed(() => Number(dados.value?.percentualPresenca ?? 0));

// Grupo 6c: o mesmo texto do Painel do aluno, com o traço quando ainda não há aula com a
// chamada fechada (antes aparecia 0.00%).
const percentualTexto = computed(() =>
  formatarFrequencia(dados.value ? frequenciaDaTurma(dados.value) : null),
);

/** Verde a partir de 75%, alerta entre 50% e 75%, vermelho abaixo disso. */
const tomPresenca = computed<"padrao" | "sucesso" | "alerta" | "perigo">(() => {
  if (aulasComChamada.value === 0) return "padrao";
  if (percentual.value >= 75) return "sucesso";
  if (percentual.value >= 50) return "alerta";
  return "perigo";
});

const tomFaltas = computed<"padrao" | "perigo">(() =>
  Number(dados.value?.ausentesMarcados ?? 0) > 0 ? "perigo" : "padrao",
);

// Período que a API usou (janela padrão do RF6: últimos 90 dias). Exibido para o
// aluno saber a que intervalo os números se referem — a mesma janela do painel (RF3).
const periodoFormatado = computed(() => {
  if (!dados.value) return "";
  const inicio = formatarData(dados.value.dataInicio);
  const fim = formatarData(dados.value.dataFim);
  return inicio !== "-" && fim !== "-" ? `${inicio} a ${fim}` : "";
});

// Ajuste D1: aberta pelo Painel, volta para o Painel; nos demais casos, Minhas Turmas.
const voltar = computed(() => voltarDaMinhaFrequencia());

// Ajuste D3: o subtítulo diz de que turma é a frequência. Revisão de usabilidade
// (13/12/2026), MF2: só o nome (o prefixo "Turma" repetia em "Turma Turma Jovens").
const subtitulo = computed(() =>
  dados.value ? dados.value.nomeDepartamento : "Sua presença nesta turma",
);

// MF1 (decisão B): na tela do aluno, "chamada fechada" no lugar de "consolidada".
const legenda = computed(() =>
  dados.value
    ? `${plural(Number(dados.value.presentes), "presença", "presenças")} em ${plural(aulasComChamada.value, "aula", "aulas")} com chamada fechada.`
    : "",
);

async function carregar() {
  if (!departamentoId.value) {
    erro.value = "Turma inválida.";
    return;
  }

  await run(async () => {
    dados.value = await obterMinhaFrequencia(departamentoId.value);
  }, "Não foi possível carregar sua frequência.");
}

onMounted(carregar);
</script>

<template>
  <div class="pagina-minha-frequencia">
    <PageHeader
      titulo="Minha frequência"
      :subtitulo="subtitulo"
      :voltarPara="voltar.para"
      :voltarLabel="voltar.rotulo"
    />

    <InlineMessage v-if="erro" :texto="erro" tipo="erro" />

    <LoadingOverlay :loading="carregando" texto="Carregando sua frequência...">
      <div v-if="dados" class="conteudo">
        <!-- MF2: o texto num só elemento (com display: flex cada pedaço virava uma coluna). -->
        <p v-if="periodoFormatado" class="periodo" data-testid="minha-frequencia-periodo">
          <i class="pi pi-calendar" aria-hidden="true"></i>
          <span>Últimos 90 dias (<strong>{{ periodoFormatado }}</strong>). Só contam as aulas com chamada fechada.</span>
        </p>
        <div class="grade-indicadores">
          <CardIndicador
            rotulo="Frequência"
            :valor="percentualTexto"
            icone="pi pi-chart-line"
            :tom="tomPresenca"
          />
          <CardIndicador
            rotulo="Presenças"
            :valor="dados.presentes"
            icone="pi pi-check-circle"
            tom="sucesso"
          />
          <CardIndicador
            rotulo="Faltas"
            :valor="dados.ausentesMarcados"
            icone="pi pi-times-circle"
            :tom="tomFaltas"
          />
          <CardIndicador
            rotulo="Aulas com chamada fechada"
            :valor="dados.totalAulas"
            icone="pi pi-calendar"
          />
        </div>

        <!-- CSU07: só aulas Consolidadas entram no cálculo; as em aberto já ocorridas ficam à parte. -->
        <ListaAulasPendentes :aulas="dados.aulasPendentes" publico="aluno" />

        <div v-if="aulasComChamada > 0" class="card-bloco">
          <h3 class="titulo-secao">Frequência na turma</h3>
          <div class="linha-progresso">
            <ProgressBar
              class="barra-frequencia"
              :value="percentual"
              :showValue="false"
            />
            <span class="valor-progresso">{{ percentualTexto }}</span>
          </div>
          <p class="legenda" data-testid="minha-frequencia-legenda">{{ legenda }}</p>
        </div>

        <div class="card-bloco">
          <h3 class="titulo-secao">Histórico de aulas</h3>

          <InlineMessage
            v-if="dados.aulas.length === 0"
            texto="Ainda não há aulas com a chamada fechada neste período."
            tipo="info"
          />

          <!-- Celular (Etapa 6.4-B): um cartão por aula. -->
          <div v-else-if="compacta" class="lista-cartoes" data-testid="frequencia-cartoes">
            <CartaoItem
              v-for="a in dados.aulas"
              :key="a.aulaId"
              :titulo="formatarData(a.data)"
            >
              <template #chips>
                <Tag :severity="corSituacao(a.situacao)" :value="a.situacao" />
              </template>
              <template #meta>{{ a.tema || "Sem tema registrado" }}</template>
            </CartaoItem>
          </div>

          <DataTable
            v-else
            :value="dados.aulas"
            paginator
            :alwaysShowPaginator="false"
            :rows="10"
            rowHover
            dataKey="aulaId"
            responsiveLayout="scroll"
          >
            <Column header="Data" style="width: 140px">
              <template #body="{ data }">
                {{ formatarData(data.data) }}
              </template>
            </Column>
            <Column field="tema" header="Tema">
              <template #body="{ data }">
                {{ data.tema || "-" }}
              </template>
            </Column>
            <Column header="Situação" style="width: 160px">
              <template #body="{ data }">
                <Tag
                  :severity="corSituacao(data.situacao)"
                  :value="data.situacao"
                />
              </template>
            </Column>
          </DataTable>
        </div>
      </div>
    </LoadingOverlay>
  </div>
</template>

<style scoped>
/* Ajuste D3: 14 px, na cor do texto comum. */
.periodo {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 14px;
  color: var(--ipb-cinza, #4d4d4d);
}

.periodo .pi {
  color: var(--ipb-verde, #234f32);
}

.conteudo {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* R2-LG3: cartões de número com até 260 px (a 1920 cada um tinha 386 px para um número). */
.grade-indicadores {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 260px));
  gap: 12px;
}

.card-bloco {
  background: var(--ipb-branco, #fff);
  border: 1px solid var(--ipb-cinza-borda, #e2e2e2);
  border-radius: 12px;
  padding: 14px 16px;
}

.titulo-secao {
  margin: 0 0 12px;
  font-size: 15px;
  color: var(--ipb-verde-escuro, #1a3b25);
}

.linha-progresso {
  display: flex;
  align-items: center;
  gap: 12px;
}

.barra-frequencia {
  flex: 1;
}

:deep(.barra-frequencia.p-progressbar) {
  height: 10px;
  border-radius: 6px;
  background: var(--ipb-verde-bg, #edf5f0);
}

:deep(.barra-frequencia .p-progressbar-value) {
  background: var(--ipb-verde, #234f32);
}

.valor-progresso {
  min-width: 64px;
  text-align: right;
  font-size: 15px;
  font-weight: 600;
  color: var(--ipb-verde-escuro, #1a3b25);
  font-variant-numeric: tabular-nums;
}

.legenda {
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--ipb-cinza-claro, #7a7a7a);
}

@media (max-width: 640px) {
  .grade-indicadores {
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  }
}
</style>
