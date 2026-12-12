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
import TurmasComoAluno from "../../components/painel/TurmasComoAluno.vue";
import { ehVinculoAluno, temMatricula } from "../../aplicacao/dominio/vinculoTurma";
import { usarTelaCompacta } from "../../aplicacao/composables/usarTelaCompacta";
import { usarMostrarMais } from "../../aplicacao/composables/usarMostrarMais";

import { listarDepartamentos } from "../../aplicacao/servicos/departamentosServico";
import { listarPessoas } from "../../aplicacao/servicos/pessoasServico";
import { listarAulasPorDepartamento } from "../../aplicacao/servicos/aulasServico";
import { listarHistoricoPresencasDaPessoa } from "../../aplicacao/servicos/presencasPessoaServico";
import {
  listarMinhasTurmas,
  type MinhaTurmaVM,
} from "../../aplicacao/servicos/meusDadosServico";

import type {
  DepartamentoVM,
  PessoaVM,
  AulaVM,
  HistoricoPresencaPessoaVM,
} from "../../aplicacao/modelos/dtos";
import {
  JANELA_PADRAO_DIAS,
  filtrarJanela,
  formatarPercentual,
  resumirPresencas,
} from "../../aplicacao/dominio/indicadoresPresenca";

type AulaComTurmaVM = AulaVM & {
  departamentoId: number;
  nomeDepartamento: string;
};

type ResumoTurmaVM = {
  departamentoId: number;
  nomeDepartamento: string;
  totalAulas: number;
  aulasAbertas: number;
  ultimaAulaData: string | null;
};

const autenticacao = usarAutenticacaoStore();
const router = useRouter();
const { carregando, erro, run } = useAsync();

// Etapa 6.4: no celular, as listas do painel do professor viram cartões com a
// ação principal nomeada (Fazer chamada / Abrir turma).
const compacta = usarTelaCompacta();

const perfilLower = computed(() =>
  (autenticacao.perfil || "").trim().toLowerCase(),
);

const isAdministrativo = computed(() =>
  ["admin", "pastor", "superintendente"].includes(perfilLower.value),
);

const isProfessor = computed(() => perfilLower.value === "professor");

const pessoas = ref<PessoaVM[]>([]);
const departamentos = ref<DepartamentoVM[]>([]);
const aulasRecentes = ref<AulaComTurmaVM[]>([]);
const resumoTurmas = ref<ResumoTurmaVM[]>([]);

const historicoPresencas = ref<HistoricoPresencaPessoaVM[]>([]);
// Turmas da própria conta (matrícula e atribuição ativas). No Painel do usuário, a lista
// "Minhas turmas"; nos Painéis administrativo e do Professor, só a base dos blocos dos
// ajustes C2 e C2b.
const minhasTurmas = ref<MinhaTurmaVM[]>([]);

function abrirPessoas() {
  void router.push("/pessoas");
}

function abrirTurmas() {
  void router.push("/departamentos");
}

function abrirRelatorios() {
  void router.push("/relatorios/ebd");
}

// Página da Turma (RF20); sem aba na URL, abre Aulas.
function abrirAulasDaTurma(departamentoId: number) {
  void router.push(`/departamentos/${departamentoId}`);
}

function abrirTurma(turma: { departamentoId: number }) {
  abrirAulasDaTurma(turma.departamentoId);
}

// Painel do usuário comum (RF3): a única ação sobre uma turma é a própria
// frequência, e só existe para quem tem matrícula ativa (RF6). Atribuição em conta de
// perfil Usuário não opera a turma (RNF 21.4) — o cartão fica sem ação.

function abrirMinhaFrequencia(turma: MinhaTurmaVM) {
  void router.push(`/departamentos/${turma.departamentoId}/minha-frequencia`);
}

function abrirChamada(aulaId: number) {
  void router.push(`/aulas/${aulaId}/chamada`);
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

// Corretiva G6 (RF3): o Painel considera todas as turmas ativas, como os relatórios. Antes
// só contava as de tipo "EBD"; o tipo é texto livre (RF17), e uma turma "Jovens" ficava fora
// dos números da gestão e do painel do professor.
const turmasEbdAtivas = computed(() =>
  departamentos.value.filter((dep) => Boolean(dep.ativo)),
);

const totalPessoas = computed(() => pessoas.value.length);
const totalTurmasAtivas = computed(() => turmasEbdAtivas.value.length);

const totalAulas = computed(() =>
  resumoTurmas.value.reduce((acc, item) => acc + item.totalAulas, 0),
);

const totalAulasAbertas = computed(() =>
  resumoTurmas.value.reduce((acc, item) => acc + item.aulasAbertas, 0),
);

const ultimasAulasOrdenadas = computed(() =>
  [...aulasRecentes.value]
    .sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime())
    .slice(0, 8),
);

const resumoTurmasOrdenado = computed(() =>
  [...resumoTurmas.value].sort((a, b) =>
    a.nomeDepartamento.localeCompare(b.nomeDepartamento, "pt-BR"),
  ),
);

const aulasAbertasDoProfessor = computed(() =>
  [...aulasRecentes.value]
    .filter((a) => a.situacao === "EmAberto")
    .sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime()),
);

// Ajuste C2: turmas ativas em que a própria conta é aluno(a), no fim dos Painéis
// administrativo e do Professor. O Painel continua o do perfil (RF3); o bloco só leva à
// própria frequência (RF6). Matrícula em turma inativa não entra: com só ela, o bloco
// não aparece. Entra também a turma em que a conta é aluno(a) e tem atribuição.
const turmasComoAluno = computed(() =>
  minhasTurmas.value.filter((t) => temMatricula(t) && t.ativo),
);

// Ajuste C2b: no Painel administrativo, as aulas Em aberto das turmas em que a conta tem
// atribuição (vínculo diferente de Aluno), com a mesma ação do Painel do Professor. Usa as
// aulas que o painel já carregou (turmas ativas), sem chamada nova à API.
const aulasAbertasDasMinhasTurmas = computed(() => {
  const turmasQueOpero = new Set(
    minhasTurmas.value
      .filter((t) => !ehVinculoAluno(t))
      .map((t) => t.departamentoId),
  );
  return aulasAbertasDoProfessor.value.filter((a) =>
    turmasQueOpero.has(a.departamentoId),
  );
});

// Corretiva G6: mesma base da lista "Minhas turmas" e dos cartões de aulas (turmas ativas);
// antes contava também as turmas inativas em que o professor ainda tinha atribuição.
const totalMinhasTurmas = computed(() => turmasEbdAtivas.value.length);
const totalMinhasAulas = computed(() => aulasRecentes.value.length);
const totalMinhasAulasAbertas = computed(
  () => aulasRecentes.value.filter((a) => a.situacao === "EmAberto").length,
);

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

async function carregarDadosTurmas() {
  const listaDepartamentos = await listarDepartamentos();
  departamentos.value = listaDepartamentos;

  const turmasAtivas = listaDepartamentos.filter((dep) => Boolean(dep.ativo));

  const resultadosAulas = await Promise.all(
    turmasAtivas.map(async (dep) => {
      const aulas = await listarAulasPorDepartamento(dep.id);
      return { departamento: dep, aulas };
    }),
  );

  const listaAulasRecentes: AulaComTurmaVM[] = [];
  const listaResumoTurmas: ResumoTurmaVM[] = [];

  for (const item of resultadosAulas) {
    const dep = item.departamento;
    const aulas = item.aulas ?? [];

    for (const aula of aulas) {
      listaAulasRecentes.push({
        ...aula,
        departamentoId: dep.id,
        nomeDepartamento: dep.nome,
      });
    }

    const aulasOrdenadas = [...aulas].sort(
      (a, b) => new Date(b.data).getTime() - new Date(a.data).getTime(),
    );

    listaResumoTurmas.push({
      departamentoId: dep.id,
      nomeDepartamento: dep.nome,
      totalAulas: aulas.length,
      aulasAbertas: aulas.filter((aula) => aula.situacao === "EmAberto").length,
      ultimaAulaData: aulasOrdenadas[0]?.data ?? null,
    });
  }

  aulasRecentes.value = listaAulasRecentes;
  resumoTurmas.value = listaResumoTurmas;
}

// Ajustes C2 e C2b: as turmas da própria conta carregam à parte, em paralelo com o resto
// do painel. Se a carga falhar, os dois blocos não aparecem e o resto do painel continua,
// sem mensagem de erro na página (o aviso global do clienteHttp para erro do servidor, 403
// ou falta de conexão continua). Uma resposta antiga, de antes de um Recarregar, é
// descartada.
let sequenciaMinhasTurmas = 0;

async function carregarTurmasDaConta() {
  const minha = ++sequenciaMinhasTurmas;
  const turmas = await listarMinhasTurmas().catch((): MinhaTurmaVM[] => []);
  if (minha === sequenciaMinhasTurmas) minhasTurmas.value = turmas;
}

async function carregarPainelAdministrativo() {
  await Promise.all([
    run(async () => {
      pessoas.value = await listarPessoas();
      await carregarDadosTurmas();
    }, "Não foi possível carregar o painel."),
    carregarTurmasDaConta(),
  ]);
}

async function carregarPainelProfessor() {
  await Promise.all([
    run(async () => {
      await carregarDadosTurmas();
    }, "Não foi possível carregar o painel."),
    carregarTurmasDaConta(),
  ]);
}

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
  if (isAdministrativo.value) {
    await carregarPainelAdministrativo();
  } else if (isProfessor.value) {
    await carregarPainelProfessor();
  } else {
    await carregarPainelUsuario();
  }
}

onMounted(carregarPainel);
</script>

<template>
  <div class="page-container">
    <template v-if="isAdministrativo">
      <PageHeader
        titulo="Painel"
        subtitulo="Visão geral do sistema Koinonia Hub"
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

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-card-label">Pessoas cadastradas</div>
          <div class="stat-card-valor">{{ totalPessoas }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Turmas EBD ativas</div>
          <div class="stat-card-valor">{{ totalTurmasAtivas }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Total de aulas</div>
          <div class="stat-card-valor">{{ totalAulas }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Aulas em aberto</div>
          <div class="stat-card-valor">{{ totalAulasAbertas }}</div>
        </div>
      </div>

      <div class="acoes-grid">
        <Button
          label="Ir para Pessoas"
          icon="pi pi-users"
          severity="secondary"
          @click="abrirPessoas"
        />
        <Button
          label="Ir para Turmas"
          icon="pi pi-sitemap"
          severity="secondary"
          @click="abrirTurmas"
        />
        <Button
          label="Ir para Relatórios"
          icon="pi pi-chart-bar"
          severity="secondary"
          @click="abrirRelatorios"
        />
      </div>

      <LoadingOverlay :loading="carregando" texto="Carregando painel...">
        <!-- Ajuste C2b: o bloco da própria conta fica sob o overlay junto com as tabelas,
             para não ficar clicável com os dados da carga anterior durante o Recarregar. -->
        <div class="page-container">
          <div
            v-if="aulasAbertasDasMinhasTurmas.length > 0"
            class="card-tabela"
            data-testid="painel-gestao-minhas-aulas-abertas"
          >
            <div class="card-tabela-titulo">Aulas em aberto das minhas turmas</div>

            <div v-if="compacta" class="lista-cartoes">
              <CartaoItem
                v-for="aula in aulasAbertasDasMinhasTurmas"
                :key="aula.id"
                :titulo="formatarData(aula.data)"
                :destaque="aula.pendenteFechamento"
                data-testid="painel-gestao-minha-aula-aberta"
              >
                <template #chips>
                  <TagSituacaoAula
                    :situacao="aula.situacao"
                    :pendenteFechamento="aula.pendenteFechamento"
                  />
                </template>
                <template #meta>
                  {{ aula.nomeDepartamento }} · {{ aula.nomeMateria }}
                </template>
                <template #acoes>
                  <Button
                    label="Fazer chamada"
                    icon="pi pi-clipboard"
                    class="acao-principal"
                    data-testid="painel-gestao-fazer-chamada"
                    @click="abrirChamada(aula.id)"
                  />
                </template>
              </CartaoItem>
            </div>

            <DataTable
              v-else
              :value="aulasAbertasDasMinhasTurmas"
              :rows="10"
              :paginator="aulasAbertasDasMinhasTurmas.length > 10"
              dataKey="id"
              responsiveLayout="scroll"
            >
              <Column header="Data" style="width: 120px">
                <template #body="{ data }">
                  {{ formatarData(data.data) }}
                </template>
              </Column>
              <Column field="nomeDepartamento" header="Turma" />
              <Column field="nomeMateria" header="Matéria" />
              <Column header="Ação" style="width: 170px">
                <template #body="{ data }">
                  <Button
                    label="Fazer chamada"
                    icon="pi pi-clipboard"
                    size="small"
                    data-testid="painel-gestao-fazer-chamada"
                    @click="abrirChamada(data.id)"
                  />
                </template>
              </Column>
            </DataTable>
          </div>

          <div class="painel-grade-tabelas" data-testid="painel-gestao-tabelas">
            <div class="card-tabela">
              <div class="card-tabela-titulo">Últimas aulas</div>

              <DataTable
                :value="ultimasAulasOrdenadas"
                :rows="8"
                dataKey="id"
                responsiveLayout="scroll"
              >
                <template #empty>
                  <div style="padding: 14px; opacity: 0.7">Nenhuma aula encontrada nas turmas ativas.</div>
                </template>
                <Column header="Data" style="width: 120px">
                  <template #body="{ data }">
                    {{ formatarData(data.data) }}
                  </template>
                </Column>
                <Column field="nomeDepartamento" header="Turma" />
                <Column field="nomeMateria" header="Matéria" />
                <Column field="nomeProfessor" header="Professor" />
                <Column header="Situação" style="width: 200px">
                  <template #body="{ data }">
                    <TagSituacaoAula
                      :situacao="data.situacao"
                      :pendenteFechamento="data.pendenteFechamento"
                    />
                  </template>
                </Column>
              </DataTable>
            </div>

            <div class="card-tabela">
              <div class="card-tabela-titulo">Resumo por turma</div>

              <DataTable
                :value="resumoTurmasOrdenado"
                :rows="10"
                dataKey="departamentoId"
                responsiveLayout="scroll"
              >
                <template #empty>
                  <div style="padding: 14px; opacity: 0.7">Nenhuma turma EBD ativa encontrada.</div>
                </template>
                <Column field="nomeDepartamento" header="Turma" />
                <Column field="totalAulas" header="Aulas" style="width: 90px" />
                <Column
                  field="aulasAbertas"
                  header="Abertas"
                  style="width: 100px"
                />
                <Column header="Última aula" style="width: 130px">
                  <template #body="{ data }">
                    {{ formatarData(data.ultimaAulaData) }}
                  </template>
                </Column>
              </DataTable>
            </div>
          </div>
        </div>
      </LoadingOverlay>

      <TurmasComoAluno v-if="turmasComoAluno.length > 0" :turmas="turmasComoAluno" />
    </template>

    <template v-else-if="isProfessor">
      <PageHeader
        titulo="Meu Painel"
        subtitulo="Suas turmas, aulas e chamadas pendentes"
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

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-card-label">Minhas turmas</div>
          <div class="stat-card-valor">{{ totalMinhasTurmas }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Total de aulas</div>
          <div class="stat-card-valor">{{ totalMinhasAulas }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Aulas em aberto</div>
          <div class="stat-card-valor">{{ totalMinhasAulasAbertas }}</div>
        </div>
      </div>

      <LoadingOverlay :loading="carregando" texto="Carregando seu painel...">
        <div
          style="
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 16px;
            align-items: start;
          "
        >
          <div class="card-tabela">
            <div class="card-tabela-titulo">
              Aulas em aberto (fazer chamada)
            </div>

            <div
              v-if="compacta"
              class="lista-cartoes"
              data-testid="painel-aulas-abertas-cartoes"
            >
              <CartaoItem
                v-for="aula in aulasAbertasDoProfessor"
                :key="aula.id"
                :titulo="formatarData(aula.data)"
                :destaque="aula.pendenteFechamento"
              >
                <template #chips>
                  <TagSituacaoAula
                    :situacao="aula.situacao"
                    :pendenteFechamento="aula.pendenteFechamento"
                  />
                </template>
                <template #meta>
                  {{ aula.nomeDepartamento }} · {{ aula.nomeMateria }}
                </template>
                <template #acoes>
                  <Button
                    label="Fazer chamada"
                    icon="pi pi-clipboard"
                    class="acao-principal"
                    data-testid="painel-fazer-chamada"
                    @click="abrirChamada(aula.id)"
                  />
                </template>
              </CartaoItem>
              <p v-if="aulasAbertasDoProfessor.length === 0" class="lista-vazia">
                Nenhuma aula em aberto no momento.
              </p>
            </div>

            <DataTable
              v-else
              :value="aulasAbertasDoProfessor"
              :rows="10"
              :paginator="aulasAbertasDoProfessor.length > 10"
              dataKey="id"
              responsiveLayout="scroll"
            >
              <template #empty>
                <div style="padding: 14px; opacity: 0.7">Nenhuma aula em aberto no momento.</div>
              </template>
              <Column header="Data" style="width: 110px">
                <template #body="{ data }">
                  {{ formatarData(data.data) }}
                </template>
              </Column>
              <Column field="nomeDepartamento" header="Turma" />
              <Column field="nomeMateria" header="Matéria" />
              <Column header="Ação" style="width: 130px">
                <template #body="{ data }">
                  <Button
                    label="Chamada"
                    icon="pi pi-clipboard"
                    size="small"
                    @click="abrirChamada(data.id)"
                  />
                </template>
              </Column>
            </DataTable>
          </div>

          <div class="card-tabela">
            <div class="card-tabela-titulo">Minhas turmas</div>

            <div
              v-if="compacta"
              class="lista-cartoes"
              data-testid="painel-minhas-turmas-cartoes"
            >
              <CartaoItem
                v-for="t in resumoTurmasOrdenado"
                :key="t.departamentoId"
                :titulo="t.nomeDepartamento"
              >
                <template #meta>
                  {{ t.totalAulas }} aula(s) · {{ t.aulasAbertas }} em aberto
                  <template v-if="t.ultimaAulaData">
                    · última em {{ formatarData(t.ultimaAulaData) }}
                  </template>
                </template>
                <template #acoes>
                  <Button
                    label="Abrir turma"
                    icon="pi pi-arrow-right"
                    severity="secondary"
                    outlined
                    class="acao-principal"
                    data-testid="painel-abrir-turma"
                    @click="abrirAulasDaTurma(t.departamentoId)"
                  />
                </template>
              </CartaoItem>
              <p v-if="resumoTurmasOrdenado.length === 0" class="lista-vazia">
                Você ainda não tem turmas atribuídas.
              </p>
            </div>

            <DataTable
              v-else
              :value="resumoTurmasOrdenado"
              :rows="10"
              dataKey="departamentoId"
              responsiveLayout="scroll"
            >
              <template #empty>
                <div style="padding: 14px; opacity: 0.7">Você ainda não tem turmas atribuídas.</div>
              </template>
              <Column field="nomeDepartamento" header="Turma" />
              <Column field="totalAulas" header="Aulas" style="width: 90px" />
              <Column
                field="aulasAbertas"
                header="Abertas"
                style="width: 100px"
              />
              <Column header="Ação" style="width: 110px">
                <template #body="{ data }">
                  <Button
                    icon="pi pi-arrow-right"
                    size="small"
                    severity="secondary"
                    v-tooltip.top="'Ver aulas'"
                    @click="abrirTurma(data)"
                  />
                </template>
              </Column>
            </DataTable>
          </div>
        </div>
      </LoadingOverlay>

      <TurmasComoAluno v-if="turmasComoAluno.length > 0" :turmas="turmasComoAluno" />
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

<style scoped>
/* Entrega G: as duas tabelas do painel de gestão lado a lado no desktop e uma
   abaixo da outra até 768 px. minmax(0, …) deixa a coluna encolher abaixo da largura
   da tabela, que então rola dentro do próprio cartão (nunca a página). */
.painel-grade-tabelas {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.painel-grade-tabelas > .card-tabela {
  min-width: 0;
}

@media (max-width: 768px) {
  .painel-grade-tabelas {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
