<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";

import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Tag from "primevue/tag";

import CartaoItem from "../ui/CartaoItem.vue";
import InlineMessage from "../ui/InlineMessage.vue";
import LoadingOverlay from "../ui/LoadingOverplay.vue";
import PageHeader from "../ui/PageHeader.vue";
import TagSituacaoAula from "../ui/TagSituacaoAula.vue";
import { usarTelaCompacta } from "../../aplicacao/composables/usarTelaCompacta";
import {
  obterPainelGestao,
  type PainelGestaoTurmaVM,
  type PainelGestaoVM,
} from "../../aplicacao/servicos/relatoriosServico";

// RF3 / CSU04 (Grupo 6a): Painel da gestão numa única leitura (RNF 3.6). Visão rápida,
// último dia com aulas Consolidadas e resumo por turma dos últimos 90 dias, sem nomes de
// alunos (RNF 3.4). Os números por turma levam ao relatório de origem com o mesmo período
// (RNF 3.5). Se a carga falhar, só a mensagem e o Recarregar: nenhum número parcial.
const router = useRouter();
const compacta = usarTelaCompacta();
const carregando = ref(false);
const erro = ref("");

const painel = ref<PainelGestaoVM | null>(null);
const mostrarPendentes = ref(false);

// CSU04 FE1: mensagem fixa (o erro de rede não diz nada útil a quem usa) e o Recarregar.
const MENSAGEM_FALHA = "Não foi possível carregar o painel. Use Recarregar.";

async function carregar() {
  painel.value = null;
  mostrarPendentes.value = false;
  erro.value = "";
  carregando.value = true;
  try {
    painel.value = await obterPainelGestao();
  } catch {
    erro.value = MENSAGEM_FALHA;
  } finally {
    carregando.value = false;
  }
}

const turmas = computed(() => painel.value?.turmas ?? []);
const chamadas = computed(() => painel.value?.chamadasPendentes ?? []);

function plural(n: number, singular: string, pluralTexto: string) {
  return `${n} ${n === 1 ? singular : pluralTexto}`;
}

// Mesmo formato da aba Frequência dos Relatórios (uma casa decimal), para o número bater.
function formatarPercentual(v: number | null) {
  return v === null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

function formatarData(valor?: string | null) {
  if (!valor) return "-";
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString("pt-BR");
}

// Dia civil (aaaa-mm-dd) vindo da API, sem passar por fuso.
function formatarDia(dia: string) {
  const [a, m, d] = dia.split("-");
  return a && m && d ? `${d}/${m}/${a}` : dia;
}

function textoEmAtencao(t: PainelGestaoTurmaVM) {
  if (t.aulasConsolidadas === 0) return "—";
  if (t.emAtencao === 0) return "0";
  return t.criticos > 0 ? `${t.emAtencao} · ${plural(t.criticos, "crítico", "críticos")}` : String(t.emAtencao);
}

function textoEmAberto(t: PainelGestaoTurmaVM) {
  if (t.aulasPendentesFechamento === 0) return String(t.aulasEmAberto);
  return `${t.aulasEmAberto} · ${plural(t.aulasPendentesFechamento, "pendente", "pendentes")}`;
}

// Celular (Grupo 6a, opção 2): etiqueta de "Em atenção" ao lado do nome da turma.
function textoEtiquetaAtencao(t: PainelGestaoTurmaVM) {
  const base = `${t.emAtencao} em atenção`;
  return t.criticos > 0 ? `${base} · ${plural(t.criticos, "crítico", "críticos")}` : base;
}

function abrirChamada(aulaId: number) {
  void router.push(`/aulas/${aulaId}/chamada`);
}

// Acompanhamento da turma no mesmo período do Painel; os limiares são os padrão e não
// precisam ir no endereço.
function abrirAcompanhamento(t: PainelGestaoTurmaVM) {
  if (!painel.value) return;
  void router.push({
    path: "/relatorios/ebd",
    query: {
      turma: String(t.departamentoId),
      aba: "acompanhamento",
      inicio: painel.value.dataInicio,
      fim: painel.value.dataFim,
    },
  });
}

function abrirAulasPendentes(departamentoId: number) {
  void router.push({ path: `/departamentos/${departamentoId}/aulas`, query: { situacao: "pendentes" } });
}

function abrirResumoDoDia() {
  const dia = painel.value?.ultimoDia?.data;
  if (!dia) return;
  void router.push({ path: "/relatorios/ebd", query: { aba: "resumo", data: dia } });
}

function irParaResumoPorTurma() {
  document.getElementById("painel-gestao-resumo-turmas")?.scrollIntoView({ behavior: "smooth" });
}

onMounted(carregar);
defineExpose({ carregar });
</script>

<template>
  <PageHeader titulo="Painel" subtitulo="Escola Bíblica Dominical">
    <template #acoes>
      <Button
        label="Recarregar"
        icon="pi pi-refresh"
        severity="secondary"
        :loading="carregando"
        @click="carregar"
      />
    </template>
  </PageHeader>

  <InlineMessage :texto="erro" tipo="erro" />

  <LoadingOverlay :loading="carregando" texto="Carregando painel...">
    <div v-if="painel" class="page-container" data-testid="painel-gestao">
      <!-- CSU04 FA1: a gestão que também dá aula tem as próprias chamadas no início. -->
      <div
        v-if="chamadas.length > 0"
        class="card-tabela"
        data-testid="painel-gestao-minhas-aulas-abertas"
      >
        <div class="card-tabela-titulo">Suas chamadas pendentes</div>

        <div v-if="compacta" class="lista-cartoes">
          <CartaoItem
            v-for="aula in chamadas"
            :key="aula.aulaId"
            :titulo="formatarData(aula.data)"
            :destaque="aula.pendenteFechamento"
            data-testid="painel-gestao-minha-aula-aberta"
          >
            <!-- No celular só a etiqueta Pendente: toda aula deste bloco está Em aberto. -->
            <template v-if="aula.pendenteFechamento" #chips>
              <Tag value="Pendente" severity="warn" icon="pi pi-exclamation-triangle" data-testid="tag-pendente" />
            </template>
            <template #meta>{{ aula.departamento }} · {{ aula.materia }}</template>
            <template #acoes>
              <Button
                label="Fazer chamada"
                icon="pi pi-clipboard"
                class="acao-principal"
                data-testid="painel-gestao-fazer-chamada"
                @click="abrirChamada(aula.aulaId)"
              />
            </template>
          </CartaoItem>
        </div>

        <DataTable v-else :value="chamadas" dataKey="aulaId" responsiveLayout="scroll">
          <Column header="Data" style="width: 120px">
            <template #body="{ data }">{{ formatarData(data.data) }}</template>
          </Column>
          <Column field="departamento" header="Turma" />
          <Column field="materia" header="Matéria" />
          <Column header="Situação" style="width: 200px">
            <template #body="{ data }">
              <TagSituacaoAula situacao="EmAberto" :pendenteFechamento="data.pendenteFechamento" />
            </template>
          </Column>
          <Column header="Ação" style="width: 170px">
            <template #body="{ data }">
              <Button
                label="Fazer chamada"
                icon="pi pi-clipboard"
                size="small"
                data-testid="painel-gestao-fazer-chamada"
                @click="abrirChamada(data.aulaId)"
              />
            </template>
          </Column>
        </DataTable>
      </div>

      <!-- Visão rápida (RF3): totais de relance; os detalhes ficam a um toque. -->
      <section aria-labelledby="painel-visao-rapida" data-testid="painel-gestao-visao-rapida">
        <h2 id="painel-visao-rapida" class="painel-secao-titulo">Visão rápida</h2>
        <div class="stats-grid">
          <div class="stat-card" data-testid="painel-gestao-turmas-ativas">
            <div class="stat-card-label" :class="{ 'painel-rotulo-compacto': compacta }">Turmas ativas</div>
            <div class="stat-card-valor">{{ painel.turmasAtivas }}</div>
          </div>
          <div class="stat-card" data-testid="painel-gestao-alunos">
            <div class="stat-card-label" :class="{ 'painel-rotulo-compacto': compacta }">Alunos matriculados</div>
            <div class="stat-card-valor">{{ painel.alunosMatriculados }}</div>
            <div v-if="!compacta" class="painel-apoio">Pessoas com matrícula ativa. Quem está em duas turmas conta uma vez.</div>
          </div>
          <div class="stat-card" data-testid="painel-gestao-em-atencao">
            <div class="stat-card-label" :class="{ 'painel-rotulo-compacto': compacta }">Alunos em atenção</div>
            <div class="stat-card-valor">
              {{ painel.alunosEmAtencao }}
              <span v-if="painel.alunosCriticos > 0" class="painel-criticos">
                · {{ plural(painel.alunosCriticos, "crítico", "críticos") }}
              </span>
            </div>
            <div v-if="!compacta" class="painel-apoio">Últimos 90 dias, em ao menos uma turma.</div>
            <Button label="Ver por turma" link class="painel-link" @click="irParaResumoPorTurma" />
          </div>
          <div class="stat-card" data-testid="painel-gestao-aulas-em-aberto">
            <div class="stat-card-label" :class="{ 'painel-rotulo-compacto': compacta }">Aulas em aberto</div>
            <div class="stat-card-valor">{{ painel.aulasEmAberto }}</div>
          </div>
        </div>

        <!-- Pendentes de fechamento numa faixa de largura total, com a lista logo abaixo. -->
        <div
          v-if="painel.aulasPendentesFechamento > 0"
          class="painel-faixa-pendentes"
          data-testid="painel-gestao-faixa-pendentes"
        >
          <span>{{ plural(painel.aulasPendentesFechamento, "pendente de fechamento", "pendentes de fechamento") }}</span>
          <Button
            :label="mostrarPendentes ? 'Ocultar' : 'Ver quais'"
            link
            class="painel-link painel-link-ambar"
            data-testid="painel-gestao-ver-pendentes"
            @click="mostrarPendentes = !mostrarPendentes"
          />
        </div>

        <ul
          v-if="mostrarPendentes && painel.aulasPendentes.length > 0"
          class="painel-lista-pendentes"
          data-testid="painel-gestao-lista-pendentes"
        >
          <li v-for="aula in painel.aulasPendentes" :key="aula.id">
            <span><strong>{{ aula.departamento }}</strong> · {{ formatarData(aula.data) }} · {{ aula.professor }}</span>
            <Button label="Ver aulas da turma" link class="painel-link" @click="abrirAulasPendentes(aula.departamentoId)" />
          </li>
        </ul>

        <div class="painel-ultimo-dia" data-testid="painel-gestao-ultimo-dia">
          <template v-if="painel.ultimoDia">
            <strong>Último dia com aulas Consolidadas ({{ formatarDia(painel.ultimoDia.data) }}):</strong>
            <span>{{ plural(painel.ultimoDia.presentes, "presente", "presentes") }}</span>
            <span>{{ plural(painel.ultimoDia.ausentes, "ausente", "ausentes") }}</span>
            <span>{{ plural(painel.ultimoDia.visitantes, "visitante", "visitantes") }}</span>
            <span v-if="painel.ultimoDia.turmasEmAberto > 0" class="painel-pendentes">
              {{ plural(painel.ultimoDia.turmasEmAberto, "turma ainda em aberto", "turmas ainda em aberto") }}
            </span>
            <Button label="Ver Resumo do dia" link class="painel-link" @click="abrirResumoDoDia" />
          </template>
          <span v-else>Nenhuma aula Consolidada até hoje.</span>
        </div>
      </section>

      <!-- Resumo por turma: matrículas, frequência e alunos em atenção dos últimos 90 dias. -->
      <div
        id="painel-gestao-resumo-turmas"
        class="card-tabela"
        data-testid="painel-gestao-tabelas"
      >
        <div class="card-tabela-titulo">Resumo por turma (últimos 90 dias)</div>

        <p v-if="turmas.length === 0" class="lista-vazia">Nenhuma turma ativa.</p>

        <div v-else-if="compacta" class="lista-cartoes">
          <CartaoItem
            v-for="t in turmas"
            :key="t.departamentoId"
            :titulo="t.nome"
            data-testid="painel-gestao-turma"
          >
            <template v-if="t.aulasConsolidadas > 0" #chips>
              <button
                v-if="t.emAtencao > 0"
                type="button"
                class="painel-etiqueta-toque"
                data-testid="painel-gestao-turma-atencao"
                @click="abrirAcompanhamento(t)"
              >
                <span
                  class="painel-etiqueta"
                  :class="t.criticos > 0 ? 'painel-etiqueta-critica' : 'painel-etiqueta-atencao'"
                >{{ textoEtiquetaAtencao(t) }} ›</span>
              </button>
              <span v-else class="painel-etiqueta painel-etiqueta-neutra">0 em atenção</span>
            </template>
            <template #meta>
              <span class="painel-numeros">
                <strong>{{ t.matriculas }}</strong> {{ t.matriculas === 1 ? "matrícula" : "matrículas" }} ·
                <template v-if="t.frequencia !== null"><strong>{{ formatarPercentual(t.frequencia) }}</strong> de frequência</template>
                <template v-else>sem aula Consolidada</template>
              </span>
              <template v-if="t.aulasEmAberto > 0">
                <br />
                Em aberto: {{ textoEmAberto(t) }}
              </template>
            </template>
          </CartaoItem>
        </div>

        <DataTable v-else :value="turmas" dataKey="departamentoId" responsiveLayout="scroll">
          <Column field="nome" header="Turma" />
          <Column field="matriculas" header="Matrículas" style="width: 120px" />
          <Column header="Frequência" style="width: 120px">
            <template #body="{ data }">{{ formatarPercentual(data.frequencia) }}</template>
          </Column>
          <Column header="Em atenção" style="width: 170px">
            <template #body="{ data }">
              <Button
                v-if="data.emAtencao > 0"
                :label="textoEmAtencao(data)"
                link
                class="painel-link"
                data-testid="painel-gestao-turma-atencao"
                @click="abrirAcompanhamento(data)"
              />
              <span v-else>{{ textoEmAtencao(data) }}</span>
            </template>
          </Column>
          <Column header="Em aberto" style="width: 150px">
            <template #body="{ data }">{{ textoEmAberto(data) }}</template>
          </Column>
        </DataTable>

        <p v-if="compacta" class="painel-legenda" data-testid="painel-gestao-legenda">
          Alunos matriculados conta cada pessoa uma vez. Aqui, quem está em mais de uma turma conta em
          cada uma. Só aulas Consolidadas dos últimos 90 dias entram na frequência e em "Em atenção".
        </p>
        <p v-else class="painel-legenda" data-testid="painel-gestao-legenda">
          Quem está em mais de uma turma conta em cada uma, por isso a soma das matrículas pode
          passar do total de alunos. Só aulas Consolidadas entram na frequência e em "Em atenção"
          (limiares padrão: {{ painel.limiarAtencao }}%, {{ painel.limiarCritico }}% e
          {{ painel.faltasConsecutivasCritico }} faltas seguidas). O traço (—) indica turma sem
          aula Consolidada no período.
        </p>
      </div>
    </div>
  </LoadingOverlay>
</template>

<style scoped>
.painel-secao-titulo {
  margin: 0 0 10px;
  font-size: 16px;
  color: var(--ipb-verde-escuro);
}

.painel-apoio {
  margin-top: 4px;
  font-size: 13px;
  color: var(--ipb-cinza-texto, #4d4d4d);
}

/* Legenda embaixo da tabela ou dos cartões: margem própria (a .card-tabela-nota é para logo
   abaixo do título e sobe sobre o conteúdo anterior). */
.painel-legenda {
  margin: 12px 0 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--ipb-cinza-claro, #7a7a7a);
}

.painel-criticos {
  font-size: 15px;
  font-weight: 700;
  color: var(--p-red-700, #b91c1c);
}

.painel-pendentes {
  margin-top: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--p-amber-800, #92400e);
}

.painel-link {
  padding: 0;
  min-height: 44px;
}

/* Celular (opção 2): rótulos em letra normal, mais legíveis que a caixa alta cinza. */
.painel-rotulo-compacto {
  text-transform: none;
  letter-spacing: 0;
  font-size: 14px;
  color: #4d4d4d;
}

.painel-faixa-pendentes {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 12px;
  padding: 0 14px;
  border-radius: var(--radius-md);
  background: #fef3c7;
  color: #92400e;
  font-size: 14px;
  font-weight: 700;
}

.painel-faixa-pendentes .painel-link-ambar {
  color: #92400e;
  text-decoration: underline;
}

.painel-etiqueta-toque {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  font: inherit;
  cursor: pointer;
}

.painel-etiqueta {
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}

.painel-etiqueta-critica {
  background: #fee2e2;
  color: #991b1b;
}

.painel-etiqueta-atencao {
  background: #fef3c7;
  color: #92400e;
}

.painel-etiqueta-neutra {
  background: #eef2ef;
  color: #334a3b;
}

.painel-numeros {
  font-size: 14px;
  color: #2b2b2b;
}

.painel-lista-pendentes {
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.painel-lista-pendentes li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
  padding: 6px 12px;
  border: 1px solid var(--ipb-cinza-borda);
  border-radius: var(--radius-md);
  background: var(--ipb-branco);
}

.painel-ultimo-dia {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 16px;
  padding: 10px 16px;
  border: 1px solid var(--ipb-cinza-borda);
  border-radius: var(--radius-md);
  background: var(--ipb-branco);
}
</style>
