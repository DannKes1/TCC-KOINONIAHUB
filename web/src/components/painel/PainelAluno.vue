<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";

import Button from "primevue/button";

import CartaoItem from "../ui/CartaoItem.vue";
import InlineMessage from "../ui/InlineMessage.vue";
import LoadingOverlay from "../ui/LoadingOverplay.vue";
import PageHeader from "../ui/PageHeader.vue";
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import { usarMostrarMais } from "../../aplicacao/composables/usarMostrarMais";
import { JANELA_PADRAO_DIAS } from "../../aplicacao/dominio/indicadoresPresenca";
import {
  SEQUENCIA_MINIMA,
  aulasPerdidas,
  formatarFrequencia,
  frequenciaDaTurma,
  registrosDaTurma,
  sequenciaDePresencas,
  textoProfessores,
  trilhaDaTurma,
  ultimaAulaDaTurma,
  type AulaDaTrilha,
  type UltimaAulaDoAluno,
} from "../../aplicacao/dominio/painelAluno";
import { plural } from "../../aplicacao/dominio/plural";
import { temMatricula } from "../../aplicacao/dominio/vinculoTurma";
import type { HistoricoPresencaPessoaVM } from "../../aplicacao/modelos/dtos";
import {
  listarMinhasTurmas,
  obterMeusDados,
  obterMinhaFrequencia,
  type MinhaFrequenciaTurmaVM,
} from "../../aplicacao/servicos/meusDadosServico";
import { listarHistoricoPresencasDaPessoa } from "../../aplicacao/servicos/presencasPessoaServico";

// RF3 / CSU04 (Grupo 6c): Painel do aluno (perfil Usuario). Em cada turma ativa com matrícula
// ativa: o professor responsável, a frequência da Minha frequência (RF6, últimos 90 dias), a
// situação na última aula e as aulas perdidas, com o tema. Só os próprios registros, sem
// comparação com outros alunos e sem a classificação do Acompanhamento (RNF 3.7). Na tela do
// aluno, "chamada fechada" no lugar de "Consolidada". Se a carga falhar, só a mensagem e o
// Recarregar: nenhum número parcial.

type TurmaDoAluno = {
  departamentoId: number;
  nome: string;
  professor: string | null;
  frequencia: MinhaFrequenciaTurmaVM;
};

const router = useRouter();
const autenticacao = usarAutenticacaoStore();

const carregando = ref(false);
const erro = ref("");
const turmas = ref<TurmaDoAluno[] | null>(null);
const historico = ref<HistoricoPresencaPessoaVM[]>([]);
const nome = ref("");

// CSU04 FE1 e FE2: as mesmas mensagens do Painel do Professor.
const MENSAGEM_FALHA = "Não foi possível carregar o painel. Use Recarregar.";
const MENSAGEM_SEM_PESSOA = "Seu usuário não está vinculado a uma pessoa. Procure o administrador.";

let sequencia = 0;

async function carregar() {
  const minha = ++sequencia;
  turmas.value = null;
  erro.value = "";

  const pessoaId = autenticacao.pessoaId;
  if (!pessoaId) {
    erro.value = MENSAGEM_SEM_PESSOA;
    return;
  }

  carregando.value = true;
  try {
    // O nome é só a saudação: se Meus Dados falhar, o painel aparece sem ele.
    const [minhas, registros, dados] = await Promise.all([
      listarMinhasTurmas(),
      listarHistoricoPresencasDaPessoa(pessoaId),
      obterMeusDados().catch(() => null),
    ]);
    const comMatricula = minhas
      .filter((t) => t.ativo && temMatricula(t))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const resultado = await Promise.all(
      comMatricula.map(async (t) => ({
        departamentoId: t.departamentoId,
        nome: t.nome,
        professor: t.responsavel?.trim() || null,
        frequencia: await obterMinhaFrequencia(t.departamentoId),
      })),
    );
    if (minha !== sequencia) return;
    turmas.value = resultado;
    historico.value = registros;
    nome.value = dados?.nome?.trim() ?? "";
  } catch {
    if (minha === sequencia) erro.value = MENSAGEM_FALHA;
  } finally {
    if (minha === sequencia) carregando.value = false;
  }
}

const listaTurmas = computed(() => turmas.value ?? []);

const subtitulo = computed(() => {
  const primeiroNome = nome.value.split(/\s+/)[0];
  return primeiroNome ? `Olá, ${primeiroNome}. Esta é a sua frequência na EBD.` : "Sua frequência na EBD";
});

// "Sua última aula": uma linha por turma que já teve aula com o aluno.
const ultimasAulas = computed(() =>
  listaTurmas.value
    .map((t) => ({ turma: t, ultima: ultimaAulaDaTurma(t.frequencia) }))
    .filter((u) => u.ultima !== null),
);

const perdidas = computed(() => aulasPerdidas(listaTurmas.value.map((t) => t.frequencia), historico.value));
const totalRegistros = computed(() =>
  listaTurmas.value.reduce((soma, t) => soma + registrosDaTurma(t.frequencia), 0),
);

const {
  visiveis: perdidasVisiveis,
  restantes: perdidasRestantes,
  rotulo: perdidasRotulo,
  mostrarMais: mostrarMaisPerdidas,
} = usarMostrarMais(perdidas, 5);

function formatarData(valor?: string | null) {
  if (!valor) return "-";
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString("pt-BR");
}

function textoVeio(f: MinhaFrequenciaTurmaVM) {
  return `Você veio a ${f.presentes} de ${plural(registrosDaTurma(f), "aula", "aulas")}`;
}

// Dia e mês, para o período da trilha caber numa linha no celular.
function diaMes(valor: string) {
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function rotuloTrilha(trilha: AulaDaTrilha[]) {
  if (trilha.length === 1) return `Sua aula de ${diaMes(trilha[0]!.data)}:`;
  return `Suas últimas ${trilha.length} aulas, de ${diaMes(trilha[0]!.data)} a ${diaMes(trilha[trilha.length - 1]!.data)}:`;
}

// Com duas ou mais aulas no mesmo dia, a frase diz em quantas o aluno esteve presente: a data
// sozinha não distingue as aulas, e "presente" ao lado de uma aula perdida no mesmo dia
// pareceria contradição.
function textoUltimaFechada(u: Extract<UltimaAulaDoAluno, { tipo: "fechada" }>) {
  if (u.aulasNoDia <= 1) return u.presente ? "você esteve presente." : "você não esteve presente.";
  const veio =
    u.presentesNoDia === 0
      ? "Você não esteve presente em nenhuma."
      : u.presentesNoDia === u.aulasNoDia
        ? `Você esteve presente nas ${u.aulasNoDia}.`
        : `Você esteve presente em ${u.presentesNoDia}.`;
  return `houve ${u.aulasNoDia} aulas. ${veio}`;
}

function abrirMinhaFrequencia(departamentoId: number) {
  void router.push(`/departamentos/${departamentoId}/minha-frequencia`);
}

onMounted(carregar);
defineExpose({ carregar });
</script>

<template>
  <PageHeader titulo="Meu Painel" :subtitulo="subtitulo">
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

  <LoadingOverlay :loading="carregando" texto="Carregando suas informações...">
    <div v-if="turmas" class="page-container" data-testid="painel-aluno">
      <p v-if="listaTurmas.length === 0" class="lista-vazia" data-testid="painel-aluno-sem-turmas">
        Você ainda não está matriculado(a) em nenhuma turma. Procure a secretaria/administração da igreja.
      </p>

      <template v-else>
        <!-- A partir de 1024 px: duas colunas, a última aula e as turmas à esquerda e as aulas
             perdidas à direita. Abaixo disso, uma coluna, na ordem da maquete. -->
        <div
          class="painel-aluno-colunas"
          :class="{ 'painel-aluno-com-lateral': totalRegistros > 0 }"
          data-testid="painel-aluno-colunas"
        >
          <div class="painel-aluno-coluna" data-testid="painel-aluno-coluna-principal">
            <!-- A situação na última aula de cada turma, ou o aviso da chamada ainda aberta. -->
            <section v-if="ultimasAulas.length > 0" class="card-tabela" data-testid="painel-aluno-ultima-aula">
              <div class="card-tabela-titulo">Sua última aula</div>
              <ul class="painel-aluno-lista">
                <li
                  v-for="u in ultimasAulas"
                  :key="u.turma.departamentoId"
                  :class="{ 'painel-aluno-pendente': u.ultima!.tipo === 'pendente' }"
                  data-testid="painel-aluno-ultima-aula-item"
                >
                  <template v-if="u.ultima!.tipo === 'fechada'">
                    <div>
                      <strong>{{ formatarData(u.ultima!.data) }}, turma {{ u.turma.nome }}:</strong>
                      {{ textoUltimaFechada(u.ultima!) }}
                    </div>
                    <div v-if="u.ultima!.tema && u.ultima!.aulasNoDia === 1" class="painel-aluno-detalhe">
                      Tema da aula: {{ u.ultima!.tema }}
                    </div>
                  </template>
                  <template v-else>
                    A chamada de <strong>{{ formatarData(u.ultima!.data) }}</strong>, turma {{ u.turma.nome }}, ainda
                    não foi fechada. Sua presença aparece aqui quando for.
                  </template>
                </li>
              </ul>
            </section>

            <!-- Uma turma por cartão, com os números da Minha frequência (RF6): o percentual em
                 destaque, como o número grande dos outros Painéis. -->
            <section class="card-tabela" data-testid="painel-aluno-turmas">
              <div class="card-tabela-titulo">Minhas turmas (últimos {{ JANELA_PADRAO_DIAS }} dias)</div>
              <p class="painel-aluno-nota" data-testid="painel-aluno-legenda">
                Só contam as aulas dos últimos {{ JANELA_PADRAO_DIAS }} dias em que o(a) professor(a) já fechou
                a chamada.
              </p>
              <div class="painel-aluno-turmas">
                <CartaoItem
                  v-for="t in listaTurmas"
                  :key="t.departamentoId"
                  :titulo="t.nome"
                  data-testid="painel-aluno-turma"
                >
                  <template #chips>
                    <!-- R2-LG6: o traço sozinho parecia um botão de minimizar; ganha o rótulo. -->
                    <span class="stat-card-valor painel-aluno-percentual">
                      <small
                        v-if="frequenciaDaTurma(t.frequencia) === null"
                        class="painel-aluno-percentual-rotulo"
                        data-testid="painel-aluno-percentual-rotulo"
                      >Frequência:</small>
                      <span data-testid="painel-aluno-percentual">{{ formatarFrequencia(frequenciaDaTurma(t.frequencia)) }}</span>
                    </span>
                  </template>
                  <template #meta>
                    <div v-if="textoProfessores(t.professor)" class="painel-aluno-detalhe">
                      {{ textoProfessores(t.professor) }}
                    </div>
                    <div class="painel-aluno-frequencia" data-testid="painel-aluno-frequencia">
                      <template v-if="frequenciaDaTurma(t.frequencia) !== null">{{ textoVeio(t.frequencia) }}</template>
                      <template v-else>
                        Ainda não há aulas suas com a chamada fechada nos últimos {{ JANELA_PADRAO_DIAS }} dias.
                      </template>
                    </div>
                    <template v-if="trilhaDaTurma(t.frequencia).length > 0">
                      <div class="painel-aluno-detalhe" data-testid="painel-aluno-trilha-rotulo">
                        {{ rotuloTrilha(trilhaDaTurma(t.frequencia)) }}
                      </div>
                      <ul class="painel-aluno-trilha" data-testid="painel-aluno-trilha">
                        <li
                          v-for="a in trilhaDaTurma(t.frequencia)"
                          :key="a.aulaId"
                          :class="a.presente ? 'painel-aluno-veio' : 'painel-aluno-faltou'"
                          :aria-label="`${formatarData(a.data)}: ${a.presente ? 'presente' : 'ausente'}`"
                          :title="`${formatarData(a.data)}: ${a.presente ? 'presente' : 'ausente'}`"
                        >
                          <span aria-hidden="true">{{ a.presente ? "✓" : "✕" }}</span>
                        </li>
                      </ul>
                      <div class="painel-aluno-trilha-legenda" aria-hidden="true">✓ veio · ✕ faltou</div>
                    </template>
                    <div
                      v-if="sequenciaDePresencas(t.frequencia) >= SEQUENCIA_MINIMA"
                      class="painel-aluno-sequencia"
                      data-testid="painel-aluno-sequencia"
                    >
                      Você veio às últimas {{ sequenciaDePresencas(t.frequencia) }} aulas seguidas.
                    </div>
                  </template>
                  <template #acoes>
                    <Button
                      label="Minha frequência"
                      icon="pi pi-chart-line"
                      severity="secondary"
                      outlined
                      class="acao-principal"
                      data-testid="painel-aluno-turma-acao"
                      @click="abrirMinhaFrequencia(t.departamentoId)"
                    />
                  </template>
                </CartaoItem>
              </div>
            </section>
          </div>

          <div v-if="totalRegistros > 0" class="painel-aluno-coluna" data-testid="painel-aluno-coluna-lateral">
            <!-- Aulas perdidas com o tema (ganho pedagógico) e a observação da chamada. -->
            <section class="card-tabela" data-testid="painel-aluno-perdidas">
              <div class="card-tabela-titulo">Aulas que você perdeu (últimos {{ JANELA_PADRAO_DIAS }} dias)</div>
              <p v-if="perdidas.length === 0" class="lista-vazia">
                Você não faltou nenhuma aula nos últimos {{ JANELA_PADRAO_DIAS }} dias.
              </p>
              <ul v-else class="painel-aluno-lista painel-aluno-perdidas-lista">
                <li v-for="a in perdidasVisiveis" :key="a.aulaId" data-testid="painel-aluno-aula-perdida">
                  <div>
                    <strong>{{ formatarData(a.data) }}</strong>
                    <span class="painel-aluno-turma-nome">
                      {{ a.turma }}<template v-if="a.aulasNoDia > 1"> · uma das {{ a.aulasNoDia }} aulas do dia</template>
                    </span>
                  </div>
                  <div v-if="a.tema" class="painel-aluno-detalhe">Tema da aula: {{ a.tema }}</div>
                  <div v-if="a.observacao" class="painel-aluno-detalhe">
                    Observação do(a) professor(a): {{ a.observacao }}
                  </div>
                </li>
              </ul>
              <Button
                v-if="perdidasRestantes > 0"
                :label="perdidasRotulo"
                severity="secondary"
                text
                class="mostrar-mais"
                @click="mostrarMaisPerdidas"
              />
            </section>
          </div>
        </div>

        <p class="painel-aluno-ajuda" data-testid="painel-aluno-ajuda">
          Algo errado na sua presença? Fale com o(a) professor(a) da turma.
        </p>
      </template>
    </div>
  </LoadingOverlay>
</template>

<style scoped>
/* Uma coluna até 1023 px, com o mesmo espaçamento do .page-container. */
.painel-aluno-colunas,
.painel-aluno-coluna {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

@media (max-width: 768px) {
  .painel-aluno-colunas,
  .painel-aluno-coluna {
    gap: 12px;
  }
}

/* A partir de 1024 px: duas colunas, com as turmas empilhadas na largura da coluna. */
@media (min-width: 1024px) {
  .painel-aluno-com-lateral {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    align-items: start;
  }

  .painel-aluno-com-lateral .painel-aluno-turmas {
    grid-template-columns: 1fr;
  }
}

.painel-aluno-lista {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.painel-aluno-lista li {
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background: var(--ipb-cinza-fundo, #f7f7f7);
  font-size: 15px;
  line-height: 1.45;
}

.painel-aluno-lista li.painel-aluno-pendente {
  background: #fef3c7;
  color: #92400e;
}

.painel-aluno-detalhe {
  font-size: 14px;
  color: var(--ipb-cinza-texto, #4d4d4d);
}

.painel-aluno-turma-nome {
  margin-left: 8px;
  font-size: 13px;
  color: var(--ipb-cinza-texto, #4d4d4d);
}

/* Cartões em grade no computador e um por linha no celular, sem passar da largura. */
.painel-aluno-turmas {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
  gap: 12px;
}

.painel-aluno-frequencia {
  margin: 4px 0;
  font-size: 15px;
  color: #2b2b2b;
}

.painel-aluno-trilha {
  list-style: none;
  margin: 6px 0 2px;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.painel-aluno-trilha li {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  font-size: 13px;
  font-weight: 700;
  box-sizing: border-box;
}

.painel-aluno-veio {
  background: #2f6b44;
  color: #fff;
}

.painel-aluno-faltou {
  background: #fff;
  border: 2px solid #b91c1c;
  color: #b91c1c;
}

.painel-aluno-sequencia {
  font-size: 14px;
  font-weight: 600;
  color: #166534;
}

/* Nota logo abaixo do título, na cor do texto comum (contraste suficiente em 13 px). */
.painel-aluno-nota {
  margin: -6px 0 12px;
  font-size: 13px;
  line-height: 1.45;
  color: var(--ipb-cinza-texto, #4d4d4d);
}

/* O percentual no tamanho do número grande dos outros Painéis (stat-card-valor). */
.painel-aluno-percentual {
  margin: 0;
  line-height: 1.1;
  white-space: nowrap;
}

.painel-aluno-percentual-rotulo {
  margin-right: 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ipb-cinza, #4d4d4d);
}

.painel-aluno-trilha-legenda {
  font-size: 12px;
  color: var(--ipb-cinza-texto, #4d4d4d);
}

/* Aulas perdidas: marcador neutro à esquerda, sem cor de alerta (RNF 3.7). */
.painel-aluno-perdidas-lista li {
  background: transparent;
  border-left: 4px solid #9cb3a3;
  border-radius: 0;
  padding: 4px 12px;
}

/* No computador, o botão do cartão fica do tamanho do texto; no celular, a linha toda. */
@media (min-width: 769px) {
  .painel-aluno-turmas :deep(.cartao-item-acoes .acao-principal) {
    flex: 0 0 auto;
  }
}

.painel-aluno-ajuda {
  margin: 0;
  font-size: 14px;
  color: var(--ipb-cinza-texto, #4d4d4d);
}
</style>
