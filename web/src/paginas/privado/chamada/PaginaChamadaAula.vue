<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { onBeforeRouteLeave, useRoute } from "vue-router";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import TagSituacaoAula from "../../../components/ui/TagSituacaoAula.vue";
import MenuAcoes from "../../../components/ui/MenuAcoes.vue";
import BarraAcoesFixa from "../../../components/ui/BarraAcoesFixa.vue";
import LinhaChamada from "../../../components/chamada/LinhaChamada.vue";

import { voltarDaAula } from "../../../aplicacao/rotas/origemNavegacao";
import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";
import { usarTelaCompacta } from "../../../aplicacao/composables/usarTelaCompacta";
import { useAsync } from "../../../aplicacao/composables/useAsync";
import { usarAcaoUnica } from "../../../aplicacao/composables/usarAcaoUnica";
import {
  alunosSemRegistro,
  chamadaAlterada,
  copiarLinhas,
  montarLoteChamada,
  resumirChamada,
  type LinhaChamada as LinhaChamadaVM,
} from "../../../aplicacao/dominio/chamada";

import {
  confirmarAsync,
  toastSuccess,
  type OpcoesConfirmacao,
} from "../../../aplicacao/servicos/notificacoes";

import Button from "primevue/button";
import InputNumber from "primevue/inputnumber";
import type { MenuItem } from "primevue/menuitem";

import { useConfirm } from "primevue/useconfirm";

import {
  obterAula,
  consolidarAula,
  extrairAlunosSemRegistro,
} from "../../../aplicacao/servicos/aulasServico";
import {
  listarChamadaCompleta,
  registrarChamada,
} from "../../../aplicacao/servicos/chamadasServico";

import type { AulaVM } from "../../../aplicacao/modelos/dtos";

// RF32 / CSU10 (lançar chamada) e RF33 / CSU11 (consolidar). Etapa 6.4-B: a mesma
// tela nos dois layouts — cabeçalho curto com a situação, resumo "Presentes N de M",
// lista de alunos em que tocar na linha marca a presença, observação só quando
// pedida e a barra fixa Salvar · Consolidar. Consolidar salva as alterações
// pendentes antes (decisão 3 da 6.4), e a tela mostra uma mensagem por vez.
//
// Etapa 6.4-C: (a) "Sem registro" aparece desde a carga (campo `registrado` da API)
// e a confirmação do Consolidar nomeia quem será gravado como ausente (CSU11 passo
// 2); (b) sair, recarregar ou fechar a aba com alterações não salvas pede
// confirmação.
const route = useRoute();
const confirm = useConfirm();
const autenticacao = usarAutenticacaoStore();
const compacta = usarTelaCompacta();

const { carregando, erro, run } = useAsync();

// Salvar e Consolidar ignoram um segundo toque enquanto a requisição anda e por
// meio segundo depois (corretiva da 6.4-B e seu ajuste: toque duplo no celular).
const { emAndamento, executar } = usarAcaoUnica();

const aulaId = computed(() => Number(route.params.aulaId));

const aula = ref<AulaVM | null>(null);
const linhas = ref<LinhaChamadaVM[]>([]);
const visitantes = ref(0);

// Último estado devolvido pela API — base para saber se há alteração não salva.
const linhasSalvas = ref<LinhaChamadaVM[]>([]);
const visitantesSalvos = ref(0);

// RNF 32.2 / CSU10 FA1: só aulas Em aberto permitem lançar ou alterar a chamada;
// Consolidada e Não realizada ficam em modo somente leitura.
const somenteLeitura = computed(
  () => aula.value !== null && aula.value.situacao !== "EmAberto",
);

const resumo = computed(() => resumirChamada(linhas.value));

const alterado = computed(() =>
  chamadaAlterada(
    linhas.value,
    linhasSalvas.value,
    visitantes.value,
    visitantesSalvos.value,
  ),
);

// Matrículas sem registro explícito (RNFs 32.6/33.3): vêm da carga (`registrado ===
// false`) e, se a API ainda recusar a consolidação, do 400 com alunosSemRegistro[]
// (CSU11 FA1). Uma linha dessas que o professor já tocou deixa de contar.
const idsSemRegistro = ref<Set<number>>(new Set());

const semRegistroLista = computed(() =>
  alunosSemRegistro(linhas.value, linhasSalvas.value, idsSemRegistro.value),
);
const idsSemRegistroVisiveis = computed(
  () => new Set(semRegistroLista.value.map((l) => l.alunoDepartamentoId)),
);

function semRegistro(alunoDepartamentoId: number) {
  return idsSemRegistroVisiveis.value.has(alunoDepartamentoId);
}

// Revisão de usabilidade (13/12/2026), CH2: na aula fechada, o Admin lê onde reabrir
// (antes lia "Apenas o Administrador pode reabri-la"); os demais, a quem pedir.
const comoCorrigir = computed(() =>
  autenticacao.isAdmin
    ? "Para corrigir, use Reabrir aula no menu ⋮ da aba Aulas da turma."
    : "Para corrigir, fale com o Administrador.",
);

// Uma mensagem por vez: erro da API > chamada incompleta > aula fechada.
const mensagem = computed<{ texto: string; tipo: "erro" | "aviso" } | null>(() => {
  if (erro.value) return { texto: erro.value, tipo: "erro" };

  // R2-CH5: o aviso curto, com o número que o professor confere.
  const semRegistroTotal = semRegistroLista.value.length;
  if (semRegistroTotal > 0 && !somenteLeitura.value) {
    return {
      tipo: "aviso",
      texto: `${semRegistroTotal === 1 ? "1 aluno" : `${semRegistroTotal} alunos`} sem marca. Marque quem veio. Ao salvar, quem ficar sem marca conta como ausente.`,
    };
  }

  if (aula.value?.situacao === "Consolidada") {
    return {
      tipo: "aviso",
      texto: `Aula Consolidada. A chamada não pode ser alterada. ${comoCorrigir.value}`,
    };
  }

  if (aula.value?.situacao === "NaoRealizada") {
    return {
      tipo: "aviso",
      texto: `Aula Não realizada. Não tem presenças e não conta na frequência. ${comoCorrigir.value}`,
    };
  }

  return null;
});

// R2-CH4: "Tudo salvo" só quando todos os alunos têm registro. Sem alteração e com aluno
// sem marca, a chamada ainda não foi feita.
const estadoSalvo = computed(() => {
  if (alterado.value) return { texto: "Alterações não salvas", pendente: true };
  if (semRegistroLista.value.length > 0) return { texto: "Chamada ainda não salva", pendente: true };
  return { texto: "Tudo salvo", pendente: false };
});

// R2-CH1: no computador, duas colunas lidas de cima para baixo, como a lista em papel.
// As linhas da grade vêm do número de alunos (a observação abre no lugar, sem passar nomes
// para a outra coluna).
const estiloLista = computed(() =>
  compacta.value || linhas.value.length === 0
    ? undefined
    : { gridTemplateRows: `repeat(${Math.ceil(linhas.value.length / 2)}, auto)` },
);

// Voltar para a Página da Turma (RF20), aba Aulas; o rótulo é o nome da turma.
// Volta para a aba Aulas de onde veio, com o filtro de situação que estava na URL.
const voltarPara = computed(() =>
  aula.value?.departamentoId
    ? voltarDaAula(aula.value.departamentoId)
    : "/minhas-turmas",
);
const voltarLabel = computed(
  () => aula.value?.nomeDepartamento || "Minhas Turmas",
);

const titulo = computed(() =>
  aula.value ? `Chamada de ${formatarData(aula.value.data)}` : "Chamada",
);
const subtitulo = computed(() =>
  aula.value
    ? [aula.value.nomeMateria, aula.value.tema].filter(Boolean).join(" · ")
    : "",
);

const itensMenu = computed<MenuItem[]>(() => [
  {
    label: "Recarregar",
    icon: "pi pi-refresh",
    testid: "chamada-recarregar",
    command: () => void recarregar(),
  },
  {
    label: "Limpar presenças",
    icon: "pi pi-times-circle",
    visible: !somenteLeitura.value,
    command: limparPresencas,
  },
]);

function formatarData(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("pt-BR");
}

function aplicarLista(itens: LinhaChamadaVM[], quantidadeVisitantes: number) {
  linhas.value = copiarLinhas(itens).sort((a, b) =>
    a.nomeAluno.localeCompare(b.nomeAluno, "pt-BR"),
  );
  linhasSalvas.value = copiarLinhas(linhas.value);
  visitantes.value = Number(quantidadeVisitantes ?? 0);
  visitantesSalvos.value = visitantes.value;
  // A API é a fonte do "sem registro"; depois de salvar, todos passam a registrados.
  idsSemRegistro.value = new Set(
    linhas.value.filter((l) => !l.registrado).map((l) => l.alunoDepartamentoId),
  );
}

async function carregarTudo() {
  await run(async () => {
    if (!aulaId.value) throw new Error("Aula inválida.");

    const [a, itens] = await Promise.all([
      obterAula(aulaId.value),
      listarChamadaCompleta(aulaId.value),
    ]);

    aula.value = a;
    aplicarLista(itens ?? [], a.quantidadeVisitantes);
  }, "Não foi possível carregar a chamada.");
}

// (b) Recarregar pelo ⋮ descarta o que não foi salvo: pede confirmação antes.
async function recarregar() {
  if (alterado.value) {
    const segue = await confirmarAsync(confirm, {
      header: "Recarregar chamada",
      message:
        "Há alterações não salvas. Recarregar descarta essas alterações e traz a chamada como está gravada. Deseja continuar?",
      icon: "pi pi-refresh",
      acceptLabel: "Recarregar e descartar",
      rejectLabel: "Continuar editando",
    });
    if (!segue) return;
  }
  await carregarTudo();
}

function atualizarPresente(alunoDepartamentoId: number, presente: boolean) {
  const linha = linhas.value.find(
    (l) => l.alunoDepartamentoId === alunoDepartamentoId,
  );
  if (linha) linha.presente = presente;
}

function atualizarObservacao(
  alunoDepartamentoId: number,
  observacao: string | null,
) {
  const linha = linhas.value.find(
    (l) => l.alunoDepartamentoId === alunoDepartamentoId,
  );
  if (linha) linha.observacao = observacao;
}

function marcarTodosPresentes() {
  if (somenteLeitura.value) return;
  for (const l of linhas.value) l.presente = true;
}

function limparPresencas() {
  if (somenteLeitura.value) return;
  for (const l of linhas.value) l.presente = false;
}

// RF32 / RF33: depois de um 400 no salvar ou na consolidação nada foi gravado (por exemplo,
// a matrícula mudou depois de a tela abrir: a lista mostrava quem não é aluno da aula ou
// não mostrava quem passou a ser). A lista volta a ser a da API, e o que a pessoa já marcou
// nas linhas que continuam nela, e os visitantes digitados, ficam como estavam, ainda não
// salvos. Se a aula já não está Em aberto (outra pessoa a consolidou), vale o que está
// gravado: a tela fica em modo leitura.
async function recarregarListaMantendoEdicoes() {
  const marcadas = new Map(
    linhas.value.map((l) => [l.alunoDepartamentoId, { presente: l.presente, observacao: l.observacao }]),
  );
  const visitantesDigitados = visitantes.value;

  const [a, itens] = await Promise.all([
    obterAula(aulaId.value),
    listarChamadaCompleta(aulaId.value),
  ]);
  aula.value = a;
  aplicarLista(itens ?? [], a.quantidadeVisitantes);
  if (a.situacao !== "EmAberto") return;

  for (const linha of linhas.value) {
    const marcada = marcadas.get(linha.alunoDepartamentoId);
    if (marcada) {
      linha.presente = marcada.presente;
      linha.observacao = marcada.observacao;
    }
  }
  visitantes.value = visitantesDigitados;
}

function ehErro400(e: unknown) {
  return (e as { response?: { status?: number } })?.response?.status === 400;
}

// Executa a chamada à API e, num 400, recarrega a lista mantendo as edições antes de
// repassar o erro (a mensagem da API continua na tela). Se a recarga também falhar, vale a
// mensagem original.
async function comRecargaNo400(acao: () => Promise<unknown>) {
  try {
    await acao();
  } catch (e) {
    if (ehErro400(e)) await recarregarListaMantendoEdicoes().catch(() => undefined);
    throw e;
  }
}

// RF32: lote (upsert) com todos os alunos da lista e a contagem de visitantes.
async function gravarChamada() {
  await comRecargaNo400(() =>
    registrarChamada(
      aulaId.value,
      montarLoteChamada(linhas.value, visitantes.value),
    ),
  );

  const [a, itens] = await Promise.all([
    obterAula(aulaId.value),
    listarChamadaCompleta(aulaId.value),
  ]);
  aula.value = a;
  aplicarLista(itens ?? [], a.quantidadeVisitantes);
}

async function salvar() {
  if (somenteLeitura.value) return;

  await executar(() =>
    run(async () => {
      await gravarChamada();
      toastSuccess("Chamada salva com sucesso.", "Salvo");
    }, "Não foi possível salvar a chamada."),
  );
}

// RF33 / CSU11: consolidar exige aula Em aberto e chamada completa. Passos 2–4 (6.4-C):
// com alteração não salva ou aluno sem registro, a confirmação informa quais alunos
// serão registrados como ausentes e, confirmada, a chamada é gravada antes de
// consolidar. FA1 (400 com alunosSemRegistro[]) fica para o caso de a API ainda
// recusar: as linhas são destacadas para o professor completar.
function confirmarConsolidar() {
  if (somenteLeitura.value || emAndamento.value) return;

  const ausentesImplicitos = semRegistroLista.value.map((l) => l.nomeAluno);
  const salvaAntes = alterado.value || ausentesImplicitos.length > 0;

  let message: string;
  if (ausentesImplicitos.length > 0) {
    message =
      ausentesImplicitos.length === 1
        ? "O aluno abaixo está sem registro e será gravado como ausente. A chamada será salva e consolidada. Depois disso não poderá mais ser alterada. Deseja continuar?"
        : `Os ${ausentesImplicitos.length} alunos abaixo estão sem registro e serão gravados como ausentes. A chamada será salva e consolidada. Depois disso não poderá mais ser alterada. Deseja continuar?`;
  } else if (salvaAntes) {
    message =
      "A chamada será salva e consolidada. Depois disso não poderá mais ser alterada. Deseja continuar?";
  } else {
    message =
      "Ao consolidar, a chamada não poderá mais ser alterada. Deseja continuar?";
  }

  const opcoes: OpcoesConfirmacao = {
    header: "Consolidar aula",
    message,
    itens: ausentesImplicitos.length > 0 ? ausentesImplicitos : undefined,
    icon: "pi pi-lock",
    acceptLabel: salvaAntes ? "Salvar e consolidar" : "Consolidar",
    rejectLabel: "Cancelar",
    accept: () =>
      void executar(async () => {
        try {
          await run(
            async () => {
              if (salvaAntes) await gravarChamada();
              await comRecargaNo400(() => consolidarAula(aulaId.value));
              toastSuccess("Aula consolidada com sucesso.", "Consolidada");
              idsSemRegistro.value = new Set();
              aula.value = await obterAula(aulaId.value);
            },
            "Não foi possível consolidar a aula.",
            { throwOnError: true },
          );
        } catch (e) {
          const alunos = extrairAlunosSemRegistro(e);
          if (alunos.length > 0) {
            // Uma mensagem só: a lista destacada substitui o erro genérico da API. A lista
            // já foi recarregada (comRecargaNo400), então quem entrou depois de a tela
            // abrir aparece nela, destacado.
            erro.value = "";
            idsSemRegistro.value = new Set([
              ...idsSemRegistro.value,
              ...alunos.map((a) => a.alunoDepartamentoId),
            ]);
          }
        }
      }),
  };
  confirm.require(opcoes);
}

// (b) Sair da tela com alterações não salvas: confirmação pela rota e aviso do
// navegador ao fechar ou recarregar a aba (o texto do aviso é do próprio navegador).
onBeforeRouteLeave(async () => {
  if (!alterado.value || somenteLeitura.value) return true;
  return confirmarAsync(confirm, {
    header: "Sair da chamada",
    message:
      "Há alterações não salvas nesta chamada. Se sair agora, elas serão perdidas. Deseja sair sem salvar?",
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Sair sem salvar",
    rejectLabel: "Continuar na chamada",
  });
});

function avisarAntesDeFechar(evento: BeforeUnloadEvent) {
  if (!alterado.value || somenteLeitura.value) return;
  evento.preventDefault();
  // Navegadores antigos exigem returnValue para mostrar o aviso.
  evento.returnValue = "";
}

onMounted(() => {
  window.addEventListener("beforeunload", avisarAntesDeFechar);
  void carregarTudo();
});

onBeforeUnmount(() => {
  window.removeEventListener("beforeunload", avisarAntesDeFechar);
});
</script>

<template>
  <div class="page-container pagina-chamada">
    <PageHeader
      :titulo="titulo"
      :subtitulo="subtitulo"
      :voltarPara="voltarPara"
      :voltarLabel="voltarLabel"
    >
      <template #acoes>
        <TagSituacaoAula
          v-if="aula"
          :situacao="aula.situacao"
          :pendenteFechamento="aula.pendenteFechamento"
        />
        <MenuAcoes
          :itens="itensMenu"
          rotulo="Mais ações da chamada"
          :desabilitado="carregando"
        />
      </template>
    </PageHeader>

    <InlineMessage
      v-if="mensagem"
      :texto="mensagem.texto"
      :tipo="mensagem.tipo"
      data-testid="chamada-mensagem"
    />

    <LoadingOverlay :loading="carregando" texto="Carregando chamada...">
      <!-- Aula fechada: o resumo como texto (as setas desabilitadas pareciam editáveis). -->
      <p v-if="somenteLeitura" class="chamada-resumo-leitura" data-testid="chamada-resumo">
        <strong data-testid="chamada-contador">Presentes: {{ resumo.presentes }} de {{ resumo.total }}</strong>
        <span data-testid="chamada-visitantes-texto"> · Visitantes: {{ visitantes }}</span>
      </p>

      <!-- R2-CH2: as ferramentas juntas, à esquerda, acima da lista. No computador o
           contador fica só na barra de baixo; no celular, também aqui em cima. -->
      <div v-else class="chamada-resumo" data-testid="chamada-resumo">
        <strong v-if="compacta" class="chamada-resumo-presentes" data-testid="chamada-contador">
          Presentes: {{ resumo.presentes }} de {{ resumo.total }}
        </strong>
        <Button
          label="Marcar todos presentes"
          icon="pi pi-check-circle"
          severity="secondary"
          outlined
          class="chamada-marcar-todos"
          :disabled="carregando || linhas.length === 0"
          data-testid="chamada-marcar-todos"
          @click="marcarTodosPresentes"
        />

        <div class="chamada-visitantes">
          <label for="qtd-visitantes" class="chamada-visitantes-rotulo">
            <span>Visitantes</span>
            <small>Quem veio e não é da turma</small>
          </label>
          <InputNumber
            v-model="visitantes"
            inputId="qtd-visitantes"
            :min="0"
            :max="999"
            showButtons
            buttonLayout="horizontal"
            incrementButtonIcon="pi pi-plus"
            decrementButtonIcon="pi pi-minus"
            :disabled="carregando"
            :inputStyle="{ width: '4rem', textAlign: 'center' }"
            data-testid="chamada-visitantes"
          />
        </div>
      </div>

      <p v-if="!somenteLeitura && !compacta && linhas.length > 0" class="chamada-dica" data-testid="chamada-dica">
        Clique no nome de quem veio.
      </p>

      <div class="chamada-lista" :style="estiloLista" data-testid="chamada-lista">
        <LinhaChamada
          v-for="(linha, indice) in linhas"
          :key="linha.alunoDepartamentoId"
          :class="{ 'linha-coluna-direita': indice >= Math.ceil(linhas.length / 2) }"
          :linha="linha"
          :somenteLeitura="somenteLeitura"
          :desabilitado="carregando"
          :semRegistro="semRegistro(linha.alunoDepartamentoId)"
          @update:presente="atualizarPresente(linha.alunoDepartamentoId, $event)"
          @update:observacao="atualizarObservacao(linha.alunoDepartamentoId, $event)"
        />

        <p v-if="!carregando && linhas.length === 0" class="chamada-vazia">
          Nenhum aluno matriculado nesta turma na data da aula.
        </p>
      </div>
    </LoadingOverlay>

    <!-- R2-CH3: resumo e botões dentro da largura da lista (antes a 1200 px dela). -->
    <BarraAcoesFixa v-if="!somenteLeitura" rotulo="Ações da chamada" larguraConteudo="1120px">
      <template #resumo>
        <strong :data-testid="compacta ? undefined : 'chamada-contador'">
          Presentes: {{ resumo.presentes }} de {{ resumo.total }}
        </strong>
        <span
          class="chamada-estado-salvo"
          :class="{ 'chamada-estado-pendente': estadoSalvo.pendente }"
          data-testid="chamada-estado-salvo"
        >
          <i :class="estadoSalvo.pendente ? 'pi pi-pencil' : 'pi pi-check'" aria-hidden="true"></i>
          {{ estadoSalvo.texto }}
        </span>
        <small class="chamada-explica-consolidar" data-testid="chamada-explica-consolidar">
          Consolidar fecha a chamada. Depois ela não muda.
        </small>
      </template>
      <Button
        label="Salvar chamada"
        icon="pi pi-save"
        class="acao-principal"
        data-testid="chamada-salvar"
        :loading="emAndamento"
        :disabled="carregando || emAndamento"
        @click="salvar"
      />
      <Button
        label="Consolidar"
        icon="pi pi-lock"
        severity="danger"
        outlined
        data-testid="chamada-consolidar"
        :disabled="carregando || emAndamento"
        @click="confirmarConsolidar"
      />
    </BarraAcoesFixa>
  </div>
</template>

<style scoped>
.chamada-resumo {
  display: flex;
  align-items: center;
  gap: 12px 24px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.chamada-resumo-presentes {
  font-size: 15px;
  color: #222;
}

.chamada-resumo-leitura {
  margin: 0 0 12px;
  font-size: 15px;
  color: #222;
}

/* CH1: alvo de 44 px (antes 36). */
.chamada-marcar-todos {
  min-height: 44px;
}

.chamada-visitantes {
  display: flex;
  align-items: center;
  gap: 12px;
}

.chamada-visitantes-rotulo {
  display: flex;
  flex-direction: column;
  font-size: 14px;
  color: #222;
}

.chamada-visitantes-rotulo small {
  font-size: 12.5px;
  color: var(--ipb-cinza, #4d4d4d);
}

/* CH1: − e + de 44 px no lugar das setas empilhadas de 20 px. */
.chamada-visitantes :deep(.p-inputnumber-button) {
  width: 44px;
  min-height: 44px;
}

.chamada-dica {
  margin: 0 0 8px;
  font-size: 13.5px;
  color: var(--ipb-cinza, #4d4d4d);
}

.chamada-lista {
  background: var(--ipb-branco, #fff);
  border: 1px solid var(--ipb-cinza-borda, #e2e2e2);
  border-radius: 12px;
  overflow: hidden;
}

.chamada-vazia {
  padding: 16px;
  text-align: center;
  color: var(--ipb-cinza-claro, #7a7a7a);
  font-size: 14px;
}

/* Ocupa a altura do <main> para a barra de ações encostar no fim (ver BarraAcoesFixa). */
.pagina-chamada {
  flex: 1 0 auto;
}

.chamada-estado-salvo {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--ipb-verde, #234f32);
}

.chamada-estado-pendente {
  color: #8a5b00;
  font-weight: 600;
}

.chamada-explica-consolidar {
  font-size: 12.5px;
  color: var(--ipb-cinza, #4d4d4d);
}

/* Computador (R2-CH1): até 1120 px, duas colunas lidas de cima para baixo (as linhas da
   grade vêm do Vue), linha de 48 px com divisória, sem o cartão de borda de cada aluno. */
@media (min-width: 769px) {
  .pagina-chamada > :not(.barra-acoes-fixa) {
    max-width: 1120px;
  }

  /* Testes manuais das telas 6 e 7 (16/12/2026): sem `align-items: start`, a célula estica
     até a altura da linha da grade. Ao abrir a observação de um aluno, a célula vizinha na
     outra coluna acompanha a altura, com o fundo e a divisória até a base, sem bloco branco. */
  .chamada-lista {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-auto-flow: column;
  }

  .chamada-lista :deep(.linha-coluna-direita) {
    border-left: 1px solid #eef0ee;
  }

  .chamada-lista :deep(.linha-chamada),
  .chamada-lista :deep(.linha-chamada:last-child) {
    border-bottom: 1px solid #eef0ee;
  }

  .chamada-lista :deep(.linha-chamada-principal) {
    min-height: 48px;
  }

  .chamada-lista .chamada-vazia {
    grid-column: 1 / -1;
  }
}

@media (max-width: 768px) {
  .chamada-resumo {
    align-items: stretch;
    flex-direction: column;
    gap: 8px;
  }

  .chamada-visitantes {
    width: 100%;
    justify-content: space-between;
  }

  .chamada-explica-consolidar {
    display: none;
  }
}
</style>
