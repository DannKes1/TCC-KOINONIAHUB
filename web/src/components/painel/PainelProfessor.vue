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
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import { usarTelaCompacta } from "../../aplicacao/composables/usarTelaCompacta";
import { usarMostrarMais } from "../../aplicacao/composables/usarMostrarMais";
import { diaIso } from "../../aplicacao/dominio/dataEntrada";
import { JANELA_PADRAO_DIAS, inicioDaJanela } from "../../aplicacao/dominio/indicadoresPresenca";
import type { AulaVM } from "../../aplicacao/modelos/dtos";
import { listarAulasPorDepartamento } from "../../aplicacao/servicos/aulasServico";
import { listarDepartamentos } from "../../aplicacao/servicos/departamentosServico";
import { listarMinhasTurmas, type MinhaTurmaVM } from "../../aplicacao/servicos/meusDadosServico";
import {
  obterFrequenciaTurma,
  obterPainelAcompanhamento,
} from "../../aplicacao/servicos/relatoriosServico";

// RF3 / CSU04 (Grupo 6b): Painel do Professor, só das turmas ativas em que tem atribuição
// ativa. Chamadas em aberto, alunos para procurar (RF36, com nome, motivo e última presença) e,
// por turma, matrículas, frequência e a última aula Consolidada (RF35), nos últimos 90 dias.
// Usa as rotas dos relatórios com o período explícito, para os números baterem com eles.
// Se a carga falhar, só a mensagem e o Recarregar: nenhum número parcial.

type AlunoAtencao = {
  pessoaId: number;
  nomeAluno: string;
  presentes: number;
  faltasTotais: number;
  percentualPresenca: number;
  faltasConsecutivas: number;
  dataUltimaPresenca: string | null;
  classificacao: string;
};

type AulaFrequencia = {
  aulaId: number;
  data: string;
  presentes: number;
  ausentesMarcados: number;
};

type ParaProcurar = AlunoAtencao & {
  departamentoId: number;
  turma: string;
  critico: boolean;
};

type UltimaAula = { data: string; presentes: number; ausentes: number; visitantes: number };

type TurmaProfessor = {
  departamentoId: number;
  nome: string;
  funcao: string | null;
  matriculas: number;
  frequencia: number | null;
  ultimaAula: UltimaAula | null;
  presentesRecentes: number[];
  aulasEmAberto: AulaVM[];
  paraProcurar: ParaProcurar[];
};

const router = useRouter();
const autenticacao = usarAutenticacaoStore();
const compacta = usarTelaCompacta();

const carregando = ref(false);
const erro = ref("");
const turmas = ref<TurmaProfessor[] | null>(null);
const periodo = ref({ inicio: "", fim: "" });
const limiares = ref({ atencao: 75, critico: 50, faltas: 3 });

// CSU04 FE1 e FE2.
const MENSAGEM_FALHA = "Não foi possível carregar o painel. Use Recarregar.";
const MENSAGEM_SEM_PESSOA = "Seu usuário não está vinculado a uma pessoa. Procure o administrador.";

// Quantas aulas aparecem em "Presentes nas últimas aulas".
const AULAS_RECENTES = 4;
const FUNCOES = ["professor", "auxiliar"];

let sequencia = 0;

async function carregarTurma(dep: { id: number; nome: string }, funcao: string | null) {
  const [aulas, frequencia, acompanhamento] = await Promise.all([
    listarAulasPorDepartamento(dep.id),
    obterFrequenciaTurma({ departamentoId: dep.id, dataInicio: periodo.value.inicio, dataFim: periodo.value.fim }),
    obterPainelAcompanhamento({ departamentoId: dep.id, dataInicio: periodo.value.inicio, dataFim: periodo.value.fim }),
  ]);

  limiares.value = {
    atencao: Number(acompanhamento.limiarAtencao),
    critico: Number(acompanhamento.limiarCritico),
    faltas: Number(acompanhamento.faltasConsecutivasCritico),
  };

  // A Frequência da turma lista as aulas Consolidadas do período, da mais recente para a
  // mais antiga. Os visitantes vêm da própria aula.
  const consolidadas = (frequencia.aulas as AulaFrequencia[]) ?? [];
  const ultima = consolidadas[0];
  const visitantesDaUltima = ultima ? (aulas.find((a) => a.id === ultima.aulaId)?.quantidadeVisitantes ?? 0) : 0;

  return {
    departamentoId: dep.id,
    nome: dep.nome,
    funcao,
    matriculas: Number(acompanhamento.totalAlunos),
    frequencia: frequencia.totalAulas > 0 ? Number(frequencia.percentualPresencaGeral) : null,
    ultimaAula: ultima
      ? { data: ultima.data, presentes: ultima.presentes, ausentes: ultima.ausentesMarcados, visitantes: visitantesDaUltima }
      : null,
    presentesRecentes: consolidadas.slice(0, AULAS_RECENTES).map((a) => a.presentes).reverse(),
    aulasEmAberto: aulas.filter((a) => a.situacao === "EmAberto"),
    paraProcurar: ((acompanhamento.alunos as AlunoAtencao[]) ?? []).map((a) => ({
      ...a,
      departamentoId: dep.id,
      turma: dep.nome,
      critico: a.classificacao === "Critico",
    })),
  } satisfies TurmaProfessor;
}

function funcaoNaTurma(minhas: MinhaTurmaVM[], departamentoId: number) {
  const vinculo = minhas.find((t) => t.departamentoId === departamentoId)?.vinculo ?? "";
  return FUNCOES.includes(vinculo.toLowerCase()) ? vinculo : null;
}

async function carregar() {
  const minha = ++sequencia;
  turmas.value = null;
  erro.value = "";

  // CSU04 FE2: sem pessoa vinculada, não há atribuição a mostrar.
  if (!autenticacao.pessoaId) {
    erro.value = MENSAGEM_SEM_PESSOA;
    return;
  }

  const hoje = new Date();
  periodo.value = { inicio: diaIso(inicioDaJanela(JANELA_PADRAO_DIAS, hoje)), fim: diaIso(hoje) };
  carregando.value = true;
  try {
    // A função na turma (Professor ou Auxiliar) é só uma etiqueta: se a lista falhar, o
    // painel aparece sem ela.
    const [departamentos, minhas] = await Promise.all([
      listarDepartamentos(),
      listarMinhasTurmas().catch((): MinhaTurmaVM[] => []),
    ]);
    const ativas = departamentos
      .filter((d) => Boolean(d.ativo))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const resultado = await Promise.all(ativas.map((d) => carregarTurma(d, funcaoNaTurma(minhas, d.id))));
    if (minha === sequencia) turmas.value = resultado;
  } catch {
    if (minha === sequencia) erro.value = MENSAGEM_FALHA;
  } finally {
    if (minha === sequencia) carregando.value = false;
  }
}

const listaTurmas = computed(() => turmas.value ?? []);

// Aulas Em aberto das turmas, da mais antiga para a mais nova: a pendente há mais tempo
// aparece primeiro.
const chamadas = computed(() =>
  listaTurmas.value
    .flatMap((t) => t.aulasEmAberto)
    .sort((a, b) => new Date(a.data).getTime() - new Date(b.data).getTime()),
);
const chamadasPendentes = computed(() => chamadas.value.filter((a) => a.pendenteFechamento).length);

// Mesma ordem do Acompanhamento (RF36): críticos primeiro, depois mais faltas seguidas e
// menor frequência.
const paraProcurar = computed(() =>
  listaTurmas.value
    .flatMap((t) => t.paraProcurar)
    .sort(
      (a, b) =>
        Number(b.critico) - Number(a.critico) ||
        b.faltasConsecutivas - a.faltasConsecutivas ||
        a.percentualPresenca - b.percentualPresenca ||
        a.nomeAluno.localeCompare(b.nomeAluno, "pt-BR"),
    ),
);
const turmasComAlunosParaProcurar = computed(() => listaTurmas.value.filter((t) => t.paraProcurar.length > 0));

const {
  visiveis: paraProcurarVisiveis,
  restantes: paraProcurarRestantes,
  mostrarMais: mostrarMaisParaProcurar,
} = usarMostrarMais(paraProcurar, 5);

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

// O motivo em palavras, a partir dos números do Acompanhamento: faltas seguidas (duas ou
// mais) ou as presenças sobre as aulas com registro do aluno.
function motivo(a: AlunoAtencao) {
  if (a.faltasConsecutivas >= 2) return `Faltou as ${a.faltasConsecutivas} últimas aulas`;
  const registros = a.presentes + a.faltasTotais;
  return `Veio a ${a.presentes} de ${plural(registros, "aula", "aulas")}`;
}

function ultimaPresenca(a: AlunoAtencao) {
  return a.dataUltimaPresenca
    ? `última presença em ${formatarData(a.dataUltimaPresenca)}`
    : `sem presença nos últimos ${JANELA_PADRAO_DIAS} dias`;
}

function semTema(aula: AulaVM) {
  return !aula.tema?.trim();
}

function textoUltimaAula(u: UltimaAula) {
  const partes = [plural(u.presentes, "presente", "presentes"), plural(u.ausentes, "ausente", "ausentes")];
  if (u.visitantes > 0) partes.push(plural(u.visitantes, "visitante", "visitantes"));
  return partes.join(" · ");
}

function severidadeFuncao(funcao: string) {
  return funcao.toLowerCase() === "professor" ? "success" : "contrast";
}

function abrirChamada(aulaId: number) {
  void router.push(`/aulas/${aulaId}/chamada`);
}

function abrirTurma(departamentoId: number) {
  void router.push(`/departamentos/${departamentoId}`);
}

// Acompanhamento da turma no mesmo período do Painel; os limiares são os padrão.
function abrirAcompanhamento(departamentoId: number) {
  void router.push({
    path: "/relatorios/ebd",
    query: {
      turma: String(departamentoId),
      aba: "acompanhamento",
      inicio: periodo.value.inicio,
      fim: periodo.value.fim,
    },
  });
}

onMounted(carregar);
defineExpose({ carregar });
</script>

<template>
  <PageHeader titulo="Meu Painel" subtitulo="Suas chamadas e turmas">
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

  <LoadingOverlay :loading="carregando" texto="Carregando seu painel...">
    <div v-if="turmas" class="page-container" data-testid="painel-professor">
      <!-- Visão rápida no mesmo estilo da gestão: no celular, rótulo em letra normal e sem
           texto de apoio, para os cartões ficarem baixos. -->
      <section
        aria-label="Visão rápida"
        class="stats-grid painel-visao"
        :class="{ 'painel-visao-compacta': compacta }"
        data-testid="painel-professor-visao-rapida"
      >
        <div class="stat-card" data-testid="painel-professor-total-turmas">
          <div class="stat-card-label" :class="{ 'painel-rotulo-compacto': compacta }">Turmas</div>
          <div class="stat-card-valor">{{ listaTurmas.length }}</div>
        </div>
        <div class="stat-card" data-testid="painel-professor-total-em-aberto">
          <div class="stat-card-label" :class="{ 'painel-rotulo-compacto': compacta }">Aulas em aberto</div>
          <div class="stat-card-valor">
            {{ chamadas.length }}
            <span v-if="chamadasPendentes > 0" class="painel-pendentes" data-testid="painel-professor-total-pendentes">
              · {{ plural(chamadasPendentes, "pendente", "pendentes") }}
            </span>
          </div>
          <div v-if="!compacta" class="painel-apoio">Pendente: a data já passou e a aula segue Em aberto.</div>
        </div>
        <div class="stat-card" data-testid="painel-professor-total-procurar">
          <div class="stat-card-label" :class="{ 'painel-rotulo-compacto': compacta }">Alunos para procurar</div>
          <div class="stat-card-valor">{{ paraProcurar.length }}</div>
          <div v-if="!compacta" class="painel-apoio">
            Últimos {{ JANELA_PADRAO_DIAS }} dias. Quem está em duas turmas aparece em cada uma.
          </div>
        </div>
      </section>

      <p v-if="listaTurmas.length === 0" class="lista-vazia" data-testid="painel-professor-sem-turmas">
        Você ainda não tem turmas atribuídas.
      </p>

      <template v-else>
        <!-- Chamadas: as aulas Em aberto das turmas, com a chamada a um toque. -->
        <div class="card-tabela" data-testid="painel-professor-chamadas">
          <div class="card-tabela-titulo">Chamadas pendentes</div>

          <div v-if="compacta" class="lista-cartoes">
            <CartaoItem
              v-for="aula in chamadas"
              :key="aula.id"
              :titulo="formatarData(aula.data)"
              :destaque="aula.pendenteFechamento"
              data-testid="painel-professor-chamada"
            >
              <!-- No celular só as etiquetas que pedem ação: toda aula deste bloco está Em aberto. -->
              <template v-if="aula.pendenteFechamento || semTema(aula)" #chips>
                <Tag
                  v-if="aula.pendenteFechamento"
                  value="Pendente"
                  severity="warn"
                  icon="pi pi-exclamation-triangle"
                  data-testid="tag-pendente"
                />
                <Tag v-if="semTema(aula)" value="sem tema" severity="secondary" data-testid="tag-sem-tema" />
              </template>
              <template #meta>{{ aula.nomeDepartamento }} · {{ aula.nomeMateria }}</template>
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
            <p v-if="chamadas.length === 0" class="lista-vazia">Nenhuma aula em aberto no momento.</p>
          </div>

          <DataTable v-else :value="chamadas" dataKey="id" responsiveLayout="scroll">
            <template #empty>
              <div style="padding: 14px; opacity: 0.7">Nenhuma aula em aberto no momento.</div>
            </template>
            <Column header="Data" style="width: 120px">
              <template #body="{ data }">{{ formatarData(data.data) }}</template>
            </Column>
            <Column field="nomeDepartamento" header="Turma" />
            <Column header="Matéria">
              <template #body="{ data }">
                {{ data.nomeMateria }}
                <Tag v-if="semTema(data)" value="sem tema" severity="secondary" class="painel-selo" data-testid="tag-sem-tema" />
              </template>
            </Column>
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
                  data-testid="painel-fazer-chamada"
                  @click="abrirChamada(data.id)"
                />
              </template>
            </Column>
          </DataTable>
        </div>

        <!-- RF36: quem procurar, com o motivo em palavras e a última presença. -->
        <div class="card-tabela" data-testid="painel-professor-para-procurar">
          <div class="card-tabela-titulo">Para procurar esta semana</div>

          <p v-if="paraProcurar.length === 0" class="lista-vazia">
            Nenhum aluno em atenção nos últimos {{ JANELA_PADRAO_DIAS }} dias.
          </p>

          <ul v-else class="painel-procurar">
            <li
              v-for="a in paraProcurarVisiveis"
              :key="`${a.departamentoId}-${a.pessoaId}`"
              :class="{ 'painel-procurar-critico': a.critico }"
              data-testid="painel-professor-aluno"
            >
              <div class="painel-procurar-nome">
                <strong>{{ a.nomeAluno }}</strong>
                <span class="painel-procurar-turma">{{ a.turma }}</span>
                <span v-if="a.critico" class="painel-procurar-rotulo-critico">crítico</span>
              </div>
              <div class="painel-procurar-motivo">{{ motivo(a) }} · {{ ultimaPresenca(a) }}</div>
            </li>
          </ul>

          <Button
            v-if="paraProcurarRestantes > 0"
            :label="`Mostrar mais (${paraProcurarRestantes} restantes)`"
            severity="secondary"
            text
            class="mostrar-mais"
            @click="mostrarMaisParaProcurar"
          />

          <div v-if="turmasComAlunosParaProcurar.length > 0" class="painel-links">
            <Button
              v-for="t in turmasComAlunosParaProcurar"
              :key="t.departamentoId"
              :label="`Ver o Acompanhamento da turma ${t.nome}`"
              link
              class="painel-link"
              data-testid="painel-professor-ver-acompanhamento"
              @click="abrirAcompanhamento(t.departamentoId)"
            />
          </div>
        </div>

        <!-- RF35: por turma, matrículas, frequência e a última aula Consolidada. -->
        <div class="card-tabela" data-testid="painel-professor-turmas">
          <div class="card-tabela-titulo">Minhas turmas (últimos {{ JANELA_PADRAO_DIAS }} dias)</div>

          <div v-if="compacta" class="lista-cartoes">
            <CartaoItem
              v-for="t in listaTurmas"
              :key="t.departamentoId"
              :titulo="t.nome"
              data-testid="painel-professor-turma"
            >
              <template v-if="t.funcao" #chips>
                <Tag :value="t.funcao" :severity="severidadeFuncao(t.funcao)" />
              </template>
              <template #meta>
                <span class="painel-numeros">
                  <strong>{{ t.matriculas }}</strong> {{ t.matriculas === 1 ? "matrícula" : "matrículas" }} ·
                  <template v-if="t.frequencia !== null"><strong>{{ formatarPercentual(t.frequencia) }}</strong> de frequência</template>
                  <template v-else>sem aula Consolidada</template>
                </span>
                <template v-if="t.ultimaAula">
                  <br />
                  Última aula Consolidada ({{ formatarData(t.ultimaAula.data) }}): {{ textoUltimaAula(t.ultimaAula) }}
                </template>
                <template v-if="t.presentesRecentes.length > 1">
                  <br />
                  Presentes nas últimas aulas: {{ t.presentesRecentes.join(" · ") }}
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
                  @click="abrirTurma(t.departamentoId)"
                />
              </template>
            </CartaoItem>
          </div>

          <DataTable v-else :value="listaTurmas" dataKey="departamentoId" responsiveLayout="scroll">
            <Column header="Turma">
              <template #body="{ data }">
                {{ data.nome }}
                <Tag v-if="data.funcao" :value="data.funcao" :severity="severidadeFuncao(data.funcao)" class="painel-selo" />
              </template>
            </Column>
            <Column field="matriculas" header="Matrículas" style="width: 110px" />
            <Column header="Frequência" style="width: 110px">
              <template #body="{ data }">{{ formatarPercentual(data.frequencia) }}</template>
            </Column>
            <Column header="Última aula Consolidada">
              <template #body="{ data }">
                <template v-if="data.ultimaAula">
                  {{ formatarData(data.ultimaAula.data) }}: {{ textoUltimaAula(data.ultimaAula) }}
                </template>
                <template v-else>—</template>
              </template>
            </Column>
            <Column header="Presentes nas últimas aulas" style="width: 190px">
              <template #body="{ data }">
                {{ data.presentesRecentes.length > 0 ? data.presentesRecentes.join(" · ") : "—" }}
              </template>
            </Column>
            <Column header="Ação" style="width: 150px">
              <template #body="{ data }">
                <Button
                  label="Abrir turma"
                  icon="pi pi-arrow-right"
                  size="small"
                  severity="secondary"
                  outlined
                  data-testid="painel-abrir-turma"
                  @click="abrirTurma(data.departamentoId)"
                />
              </template>
            </Column>
          </DataTable>

          <p class="painel-legenda" data-testid="painel-professor-legenda">
            Só aulas Consolidadas dos últimos {{ JANELA_PADRAO_DIAS }} dias entram na frequência e em
            "Para procurar" (limiares padrão: {{ limiares.atencao }}%, {{ limiares.critico }}% e
            {{ limiares.faltas }} faltas seguidas). Presentes nas últimas aulas vai da mais antiga para a
            mais recente.
          </p>
        </div>
      </template>
    </div>
  </LoadingOverlay>
</template>

<style scoped>
/* O espaço entre os blocos vem do .page-container. */
.painel-visao {
  margin-bottom: 0;
}

/* Celular: três cartões em duas colunas; o terceiro ocupa a linha toda. */
.painel-visao-compacta > .stat-card:last-child {
  grid-column: 1 / -1;
}

.painel-apoio {
  margin-top: 4px;
  font-size: 13px;
  color: var(--ipb-cinza-texto, #4d4d4d);
}

/* Mesmos rótulos do celular da Visão rápida da gestão. */
.painel-rotulo-compacto {
  text-transform: none;
  letter-spacing: 0;
  font-size: 14px;
  color: #4d4d4d;
}

/* "· N pendentes" não se parte: se faltar largura no celular, desce inteiro. */
.painel-pendentes {
  white-space: nowrap;
  font-size: 15px;
  font-weight: 700;
  color: var(--p-amber-800, #92400e);
}

.painel-selo {
  margin-left: 6px;
}

.painel-procurar {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.painel-procurar li {
  padding: 8px 12px;
  border-left: 4px solid var(--p-amber-500, #f59e0b);
  border-radius: var(--radius-md);
  background: var(--ipb-cinza-fundo, #f7f7f7);
}

.painel-procurar li.painel-procurar-critico {
  border-left-color: var(--p-red-600, #dc2626);
}

.painel-procurar-nome {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 8px;
}

.painel-procurar-turma {
  font-size: 13px;
  color: var(--ipb-cinza-texto, #4d4d4d);
}

.painel-procurar-rotulo-critico {
  font-size: 13px;
  font-weight: 700;
  color: var(--p-red-700, #b91c1c);
}

.painel-procurar-motivo {
  margin-top: 2px;
  font-size: 14px;
}

.painel-links {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  margin-top: 4px;
}

/* Nome de turma longo quebra a linha: o texto do link fica alinhado à esquerda. */
.painel-links :deep(.p-button) {
  justify-content: flex-start;
  text-align: left;
}

.painel-numeros {
  font-size: 15px;
}

/* Legenda embaixo da tabela ou dos cartões (a .card-tabela-nota é para logo abaixo do título). */
.painel-legenda {
  margin: 12px 0 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--ipb-cinza-claro, #7a7a7a);
}
</style>
