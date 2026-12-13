<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";

import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";

import PageHeader from "../../components/ui/PageHeader.vue";
import InlineMessage from "../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../components/ui/LoadingOverplay.vue";

import { useAsync } from "../../aplicacao/composables/useAsync";

import Button from "primevue/button";
import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Tag from "primevue/tag";
import TagSituacaoAula from "../../components/ui/TagSituacaoAula.vue";
import CartaoItem from "../../components/ui/CartaoItem.vue";
import PainelGestao from "../../components/painel/PainelGestao.vue";
import PainelProfessor from "../../components/painel/PainelProfessor.vue";
import { temMatricula } from "../../aplicacao/dominio/vinculoTurma";
import { usarTelaCompacta } from "../../aplicacao/composables/usarTelaCompacta";
import { usarMostrarMais } from "../../aplicacao/composables/usarMostrarMais";

import { listarHistoricoPresencasDaPessoa } from "../../aplicacao/servicos/presencasPessoaServico";
import {
  listarMinhasTurmas,
  type MinhaTurmaVM,
} from "../../aplicacao/servicos/meusDadosServico";

import type { HistoricoPresencaPessoaVM } from "../../aplicacao/modelos/dtos";
import {
  JANELA_PADRAO_DIAS,
  filtrarJanela,
  formatarPercentual,
  resumirPresencas,
} from "../../aplicacao/dominio/indicadoresPresenca";

// RF3: o perfil define o painel. Gestão (Grupo 6a) e Professor (Grupo 6b) têm componente
// próprio, que carrega os próprios dados; aqui fica o Painel do usuário comum.
const autenticacao = usarAutenticacaoStore();
const router = useRouter();
const { carregando, erro, run } = useAsync();

// Etapa 6.4: no celular, as listas viram cartões com a ação principal nomeada.
const compacta = usarTelaCompacta();

const perfilLower = computed(() =>
  (autenticacao.perfil || "").trim().toLowerCase(),
);

const isAdministrativo = computed(() =>
  ["admin", "pastor", "superintendente"].includes(perfilLower.value),
);

const isProfessor = computed(() => perfilLower.value === "professor");

const historicoPresencas = ref<HistoricoPresencaPessoaVM[]>([]);
// Turmas da própria conta (matrícula e atribuição ativas): a lista "Minhas turmas".
const minhasTurmas = ref<MinhaTurmaVM[]>([]);

// Painel do usuário comum (RF3): a única ação sobre uma turma é a própria
// frequência, e só existe para quem tem matrícula ativa (RF6). Atribuição em conta de
// perfil Usuário não opera a turma (RNF 21.4) — o cartão fica sem ação.

function abrirMinhaFrequencia(turma: MinhaTurmaVM) {
  void router.push(`/departamentos/${turma.departamentoId}/minha-frequencia`);
}

function formatarData(valor?: string | null) {
  if (!valor) return "-";
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "-";
  return data.toLocaleDateString("pt-BR");
}

function severityPresenca(presente: boolean) {
  return presente ? "success" : "danger";
}

function severityVinculo(vinculo: string) {
  const v = (vinculo || "").toLowerCase();
  if (v === "aluno") return "info";
  if (v === "professor") return "success";
  if (v === "auxiliar") return "contrast";
  if (v === "lider") return "warn";
  return "secondary";
}

// RF3: "indicadores de frequência e o histórico recente de presenças". A janela é a
// mesma de Minha Frequência (RF6: últimos 90 dias) para os números baterem, e só
// registros de aulas Consolidadas contam (CSU07); o histórico mostra todos os
// registros da janela, com a situação da aula em cada linha.
const presencasRecentes = computed(() =>
  filtrarJanela(historicoPresencas.value, JANELA_PADRAO_DIAS),
);

const presencasOrdenadas = computed(() =>
  [...presencasRecentes.value].sort(
    (a, b) => new Date(b.dataAula).getTime() - new Date(a.dataAula).getTime(),
  ),
);

const resumoPresencas = computed(() => resumirPresencas(presencasRecentes.value));

// Histórico em cartões (celular): dez por vez.
const {
  visiveis: presencasVisiveis,
  restantes: presencasRestantes,
  mostrarMais: mostrarMaisPresencas,
} = usarMostrarMais(presencasOrdenadas, 10);

const totalAulasConsolidadas = computed(
  () => resumoPresencas.value.aulasConsolidadas,
);
const totalPresencas = computed(() => resumoPresencas.value.presencas);
const totalFaltas = computed(() => resumoPresencas.value.faltas);
const percentualPresenca = computed(() =>
  formatarPercentual(resumoPresencas.value.percentual),
);

const rotuloJanela = `últimos ${JANELA_PADRAO_DIAS} dias`;

async function carregarPainelUsuario() {
  await run(async () => {
    const pessoaId = autenticacao.pessoaId;

    if (!pessoaId) {
      throw new Error(
        "Seu usuário não está vinculado a uma pessoa. Procure o administrador.",
      );
    }

    const [historico, turmas] = await Promise.all([
      listarHistoricoPresencasDaPessoa(pessoaId),
      listarMinhasTurmas(),
    ]);

    historicoPresencas.value = historico;
    minhasTurmas.value = turmas;
  }, "Não foi possível carregar suas informações.");
}

async function carregarPainel() {
  if (isAdministrativo.value || isProfessor.value) return;
  await carregarPainelUsuario();
}

onMounted(carregarPainel);
</script>

<template>
  <div class="page-container">
    <!-- RF3 / CSU04 (Grupo 6a): visão de gestão numa única leitura (PainelGestao). -->
    <template v-if="isAdministrativo">
      <PainelGestao />
    </template>

    <!-- RF3 / CSU04 (Grupo 6b): chamadas, alunos para procurar e turmas do Professor. -->
    <template v-else-if="isProfessor">
      <PainelProfessor />
    </template>

    <template v-else>
      <PageHeader
        titulo="Meu Painel"
        :subtitulo="`Bem-vindo(a), ${autenticacao.emailUsuario}`"
      >
        <template #acoes>
          <Button
            label="Recarregar"
            icon="pi pi-refresh"
            severity="secondary"
            :loading="carregando"
            @click="carregarPainel"
          />
        </template>
      </PageHeader>

      <InlineMessage :texto="erro" tipo="erro" />

      <LoadingOverlay
        :loading="carregando"
        texto="Carregando suas informações..."
      >
        <!-- Corretiva G3: os três blocos no mesmo espaçamento dos outros painéis
             (`.page-container`: 16 px, 12 px no celular); antes encostavam. -->
        <div class="page-container" data-testid="painel-usuario-blocos">
          <div class="card-tabela">
            <div class="card-tabela-titulo">Minhas turmas</div>

            <div
              v-if="compacta"
              class="lista-cartoes"
              data-testid="painel-aluno-turmas-cartoes"
            >
              <CartaoItem
                v-for="t in minhasTurmas"
                :key="t.departamentoId"
                :titulo="t.nome"
              >
                <template #chips>
                  <Tag :value="t.vinculo" :severity="severityVinculo(t.vinculo)" />
                  <Tag v-if="!t.ativo" value="Inativa" severity="secondary" />
                </template>
                <template #meta>{{ t.tipo || "EBD" }}</template>
                <template #acoes>
                  <Button
                    v-if="temMatricula(t)"
                    label="Minha frequência"
                    icon="pi pi-chart-line"
                    class="acao-principal"
                    :disabled="!t.ativo"
                    data-testid="painel-aluno-turma-acao"
                    @click="abrirMinhaFrequencia(t)"
                  />
                </template>
              </CartaoItem>
              <p v-if="minhasTurmas.length === 0" class="lista-vazia">
                Você ainda não está matriculado(a) em nenhuma turma. Procure a
                secretaria/administração da igreja.
              </p>
            </div>

            <DataTable
              v-else
              :value="minhasTurmas"
              dataKey="departamentoId"
              responsiveLayout="scroll"
            >
              <template #empty>
                <div style="padding: 14px; opacity: 0.7">Você ainda não está matriculado(a) em nenhuma turma. Procure a secretaria/administração da igreja.</div>
              </template>
              <Column field="nome" header="Turma" sortable />
              <Column field="tipo" header="Tipo" style="width: 110px" sortable />
              <Column header="Vínculo" style="width: 140px">
                <template #body="{ data }">
                  <Tag
                    :value="data.vinculo"
                    :severity="severityVinculo(data.vinculo)"
                  />
                </template>
              </Column>
              <Column header="Status" style="width: 110px">
                <template #body="{ data }">
                  <Tag
                    :value="data.ativo ? 'Ativa' : 'Inativa'"
                    :severity="data.ativo ? 'success' : 'secondary'"
                  />
                </template>
              </Column>
              <Column header="Ação" style="width: 170px">
                <template #body="{ data }">
                  <Button
                    v-if="temMatricula(data)"
                    label="Minha frequência"
                    icon="pi pi-chart-line"
                    size="small"
                    severity="secondary"
                    outlined
                    :disabled="!data.ativo"
                    data-testid="painel-aluno-turma-acao"
                    @click="abrirMinhaFrequencia(data)"
                  />
                </template>
              </Column>
            </DataTable>
          </div>

          <div class="stats-grid" data-testid="painel-aluno-indicadores">
            <div class="stat-card">
              <div class="stat-card-label">Aulas consolidadas ({{ rotuloJanela }})</div>
              <div class="stat-card-valor">{{ totalAulasConsolidadas }}</div>
            </div>
            <div class="stat-card">
              <div class="stat-card-label">Presenças ({{ rotuloJanela }})</div>
              <div class="stat-card-valor">{{ totalPresencas }}</div>
            </div>
            <div class="stat-card">
              <div class="stat-card-label">Faltas ({{ rotuloJanela }})</div>
              <div class="stat-card-valor">{{ totalFaltas }}</div>
            </div>
            <div class="stat-card">
              <div class="stat-card-label">Frequência ({{ rotuloJanela }})</div>
              <div class="stat-card-valor">{{ percentualPresenca }}</div>
            </div>
          </div>

          <div class="card-tabela">
            <div class="card-tabela-titulo">
              Meu histórico de presenças ({{ rotuloJanela }})
            </div>
            <p class="card-tabela-nota">
              Mesma janela da Minha frequência, somando os seus registros em todas as
              turmas e matrículas, inclusive as de turmas de que você já saiu; a Minha
              frequência de cada turma considera só a matrícula atual. Só aulas
              Consolidadas entram nos números acima. Aulas Em aberto ou Não realizadas
              aparecem na lista, mas não contam.
            </p>

            <div
              v-if="compacta"
              class="lista-cartoes"
              data-testid="painel-aluno-historico-cartoes"
            >
              <CartaoItem
                v-for="p in presencasVisiveis"
                :key="p.aulaId"
                :titulo="formatarData(p.dataAula)"
              >
                <template #chips>
                  <Tag
                    :value="p.presente ? 'Presente' : 'Ausente'"
                    :severity="severityPresenca(p.presente)"
                  />
                  <TagSituacaoAula :situacao="p.situacaoAula" />
                </template>
                <template #meta>
                  {{ p.departamentoNome }} · {{ p.materiaNome }}
                  <template v-if="p.observacao"><br />Obs.: {{ p.observacao }}</template>
                </template>
              </CartaoItem>
              <p v-if="presencasOrdenadas.length === 0" class="lista-vazia">
                Nenhum registro de presença nos {{ rotuloJanela }}.
              </p>
              <Button
                v-if="presencasRestantes > 0"
                :label="`Mostrar mais (${presencasRestantes} restantes)`"
                severity="secondary"
                text
                class="mostrar-mais"
                @click="mostrarMaisPresencas"
              />
            </div>

            <DataTable
              v-else
              :value="presencasOrdenadas"
              :paginator="presencasOrdenadas.length > 10"
              :rows="10"
              dataKey="aulaId"
              responsiveLayout="scroll"
            >
              <template #empty>
                <div style="padding: 14px; opacity: 0.7">Nenhum registro de presença nos {{ rotuloJanela }}.</div>
              </template>
              <Column header="Data" style="width: 120px">
                <template #body="{ data }">
                  {{ formatarData(data.dataAula) }}
                </template>
              </Column>
              <Column field="departamentoNome" header="Turma" />
              <Column field="materiaNome" header="Matéria" />
              <Column header="Presença" style="width: 130px">
                <template #body="{ data }">
                  <Tag
                    :value="data.presente ? 'Presente' : 'Ausente'"
                    :severity="severityPresenca(data.presente)"
                  />
                </template>
              </Column>
              <Column header="Aula" style="width: 170px">
                <template #body="{ data }">
                  <TagSituacaoAula :situacao="data.situacaoAula" />
                </template>
              </Column>
              <Column field="observacao" header="Observação" />
            </DataTable>
          </div>
        </div>
      </LoadingOverlay>
    </template>
  </div>
</template>
