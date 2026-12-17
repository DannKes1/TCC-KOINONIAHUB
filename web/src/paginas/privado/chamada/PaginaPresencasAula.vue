<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import TagSituacaoAula from "../../../components/ui/TagSituacaoAula.vue";
import CardIndicador from "../../../components/ui/CardIndicador.vue";
import { usarTelaCompacta } from "../../../aplicacao/composables/usarTelaCompacta";

import { voltarDaAula } from "../../../aplicacao/rotas/origemNavegacao";
import { useAsync } from "../../../aplicacao/composables/useAsync";

import { obterAula } from "../../../aplicacao/servicos/aulasServico";
import { listarPresencasRegistradas } from "../../../aplicacao/servicos/chamadasServico";

import type { AulaVM, PresencaVM } from "../../../aplicacao/modelos/dtos";

import Button from "primevue/button";
import Tag from "primevue/tag";

// RF34 / CSU10 — consulta dos registros já salvos de uma aula. Corretiva da 6.4-B:
// mesmo padrão da Chamada nos dois layouts — cabeçalho com a situação, "Ver
// chamada" e ⋮ (Recarregar); indicadores com o CardIndicador do projeto (Registros,
// Presentes, Ausentes e, desde o ajuste A3, Visitantes); um cartão
// por aluno, em grade no desktop e em uma coluna no celular.
// Revisão de usabilidade (13/12/2026), PR1 e desenho 6.6: sai o cartão "Registros" (a soma
// de Presentes e Ausentes), o "Registrado em" de cada aluno vira uma frase no subtítulo, o
// ⋮ que só tinha Recarregar some e, no computador, a lista tem duas colunas lidas de cima
// para baixo, como a Chamada.
const route = useRoute();
const router = useRouter();

const { carregando, erro, run } = useAsync();
const compacta = usarTelaCompacta();

const aulaId = Number(route.params.aulaId ?? 0);

const aula = ref<AulaVM | null>(null);
const presencas = ref<PresencaVM[]>([]);

const presencasOrdenadas = computed(() =>
  [...presencas.value].sort((a, b) =>
    a.nomeAluno.localeCompare(b.nomeAluno, "pt-BR"),
  ),
);

// Voltar para a Página da Turma (RF20), aba Aulas, com o nome da turma no rótulo.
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
  aula.value ? `Presenças de ${formatarData(aula.value.data)}` : "Presenças",
);
// Momento da gravação da chamada: o registro mais recente da aula.
const registradaEm = computed(() => {
  const instantes = presencas.value
    .map((p) => new Date(p.criadoEm).getTime())
    .filter((n) => !Number.isNaN(n));
  return instantes.length === 0 ? null : new Date(Math.max(...instantes)).toISOString();
});

const subtitulo = computed(() =>
  aula.value
    ? [
        aula.value.nomeMateria,
        aula.value.tema,
        registradaEm.value ? `chamada registrada em ${formatarDataHora(registradaEm.value)}` : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "",
);

const estiloLista = computed(() =>
  compacta.value || presencas.value.length === 0
    ? undefined
    : { gridTemplateRows: `repeat(${Math.ceil(presencas.value.length / 2)}, auto)` },
);

function formatarData(valor?: string | null) {
  if (!valor) return "-";

  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "-";

  return data.toLocaleDateString("pt-BR");
}

// "dd/mm/aaaa às hh:mm", no subtítulo.
function formatarDataHora(valor?: string | null) {
  if (!valor) return "-";

  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "-";

  const dia = data.toLocaleDateString("pt-BR");
  const hora = data.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${dia} às ${hora}`;
}

function severityPresenca(presente: boolean) {
  return presente ? "success" : "danger";
}

function abrirChamada() {
  void router.push(`/aulas/${aulaId}/chamada`);
}

const totalPresentes = computed(
  () => presencas.value.filter((item) => item.presente).length,
);

const totalAusentes = computed(
  () => presencas.value.filter((item) => !item.presente).length,
);

// Ajuste A3: o total de visitantes que a chamada gravou na aula (RF32). Já vem em
// GET /api/aulas/{id}; visitantes não têm matrícula.
const totalVisitantes = computed(() => aula.value?.quantidadeVisitantes ?? 0);

async function carregarTela() {
  await run(async () => {
    const [aulaCarregada, presencasCarregadas] = await Promise.all([
      obterAula(aulaId),
      listarPresencasRegistradas(aulaId),
    ]);

    aula.value = aulaCarregada;
    presencas.value = presencasCarregadas;
  }, "Não foi possível carregar as presenças registradas da aula.");
}

onMounted(carregarTela);
</script>

<template>
  <div class="page-container">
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
        <Button
          :label="aula && aula.situacao !== 'EmAberto' ? 'Ver chamada' : 'Abrir chamada'"
          icon="pi pi-check-square"
          severity="secondary"
          data-testid="presencas-abrir-chamada"
          @click="abrirChamada"
        />
      </template>
    </PageHeader>

    <InlineMessage :texto="erro" tipo="erro" />

    <div class="presencas-indicadores" data-testid="presencas-indicadores">
      <CardIndicador
        rotulo="Presentes"
        :valor="totalPresentes"
        icone="pi pi-check-circle"
        tom="sucesso"
      />
      <CardIndicador
        rotulo="Ausentes"
        :valor="totalAusentes"
        icone="pi pi-times-circle"
        :tom="totalAusentes > 0 ? 'perigo' : 'padrao'"
      />
      <CardIndicador
        rotulo="Visitantes"
        :valor="totalVisitantes"
        icone="pi pi-user-plus"
        data-testid="presencas-visitantes"
      />
    </div>

    <LoadingOverlay
      :loading="carregando"
      texto="Carregando presenças registradas..."
    >
      <div class="lista-presencas" :style="estiloLista" data-testid="presencas-cartoes">
        <div
          v-for="item in presencasOrdenadas"
          :key="item.id"
          class="presenca-linha"
          data-testid="presenca-cartao"
        >
          <div class="presenca-linha-principal">
            <span class="presenca-nome">{{ item.nomeAluno }}</span>
            <Tag
              :value="item.presente ? 'Presente' : 'Ausente'"
              :severity="severityPresenca(item.presente)"
            />
          </div>
          <span v-if="item.observacao" class="presenca-observacao">
            {{ item.observacao }}
          </span>
        </div>

        <p v-if="!carregando && presencas.length === 0" class="lista-vazia">
          Nenhuma presença registrada para esta aula.
        </p>
      </div>
    </LoadingOverlay>
  </div>
</template>

<style scoped>
/* Três números com até 220 px cada (a 1920 cada cartão tinha 386 px). */
.presencas-indicadores {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 220px));
  gap: 12px;
}

.lista-presencas {
  background: var(--ipb-branco, #fff);
  border: 1px solid var(--ipb-cinza-borda, #e2e2e2);
  border-radius: 12px;
  padding: 0 14px;
}

.presenca-linha {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  min-height: 48px;
  padding: 8px 0;
  border-bottom: 1px solid #eef0ee;
}

.presenca-linha-principal {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.presenca-nome {
  font-size: 15px;
  color: #222;
  min-width: 0;
  overflow-wrap: anywhere;
}

.presenca-observacao {
  font-size: 13px;
  color: var(--ipb-cinza, #4d4d4d);
  overflow-wrap: anywhere;
}

.lista-vazia {
  grid-column: 1 / -1;
  margin: 4px 0;
  padding: 14px;
  text-align: center;
  color: var(--ipb-cinza-claro, #7a7a7a);
  font-size: 14px;
}

/* Computador: duas colunas lidas de cima para baixo, como a Chamada (as linhas da grade
   vêm do Vue). */
@media (min-width: 769px) {
  .lista-presencas {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-auto-flow: column;
    column-gap: 24px;
    align-items: start;
    max-width: 1120px;
  }
}

@media (max-width: 768px) {
  .presencas-indicadores {
    grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
    gap: 10px;
  }
}
</style>
