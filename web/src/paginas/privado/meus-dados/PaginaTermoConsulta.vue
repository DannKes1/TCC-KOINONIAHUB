<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import { obterTermoVigente } from "../../../aplicacao/servicos/termoServico";
import { obterMeusDados } from "../../../aplicacao/servicos/meusDadosServico";
import { contatoDaIgreja, resumirMeuAceite } from "../../../aplicacao/dominio/termoUsuario";
import { dividirTextoTermo } from "../../../aplicacao/dominio/textoTermo";
import type { AceiteTermoVM, TermoVigenteVM } from "../../../aplicacao/modelos/dtos";

// Testes manuais das telas 8 a 11 (16/12/2026): a consulta do Termo de Uso e Sigilo por quem
// já aceitou é uma página do sistema, dentro do layout com menu, aberta por Meus Dados (o menu
// marca Meus Dados). O texto é o da versão vigente, o mesmo que o aceite protege pelo hash:
// aqui muda só a apresentação (parágrafos, lista com recuo, coluna de leitura). O aceite
// pendente continua em /termo, na moldura pública.
const termo = ref<TermoVigenteVM | null>(null);
const aceiteTermo = ref<AceiteTermoVM | null>(null);
const carregando = ref(true);
const erro = ref("");

const aceite = computed(() => resumirMeuAceite(aceiteTermo.value));
const blocos = computed(() => dividirTextoTermo(termo.value?.texto ?? ""));
const contato = computed(() => contatoDaIgreja(termo.value?.igreja));

function formatarDia(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

const subtitulo = computed(() =>
  termo.value ? `Versão ${termo.value.versao} · vigente desde ${formatarDia(termo.value.vigenteDesde)}` : undefined,
);

onMounted(async () => {
  try {
    const [vigente, meusDados] = await Promise.all([obterTermoVigente(), obterMeusDados()]);
    termo.value = vigente;
    aceiteTermo.value = meusDados.aceiteTermo;
  } catch (e: any) {
    erro.value =
      e?.response?.data?.mensagem ?? "Não foi possível carregar o Termo de Uso e Sigilo. Tente novamente.";
  } finally {
    carregando.value = false;
  }
});
</script>

<template>
  <div class="page-container termo-consulta">
    <PageHeader
      titulo="Termo de Uso e Sigilo"
      :subtitulo="subtitulo"
      voltarPara="/meus-dados"
      voltarLabel="Meus Dados"
    />

    <InlineMessage :texto="erro" tipo="erro" />

    <LoadingOverlay :loading="carregando" texto="Carregando o termo...">
      <div v-if="termo" class="termo-consulta-corpo">
        <section class="termo-quadro" data-testid="termo-consulta-aceite">
          <h3 class="termo-quadro-titulo">Seu aceite</h3>
          <p v-if="aceite" class="termo-quadro-texto">
            {{ aceite.texto }}
            <span v-if="!aceite.vigente" class="termo-aviso-versao">(há uma nova versão a aceitar)</span>
          </p>
          <p v-else class="termo-quadro-texto termo-aviso-versao">Aceite pendente</p>
        </section>

        <section class="termo-quadro termo-quadro-igreja" data-testid="termo-igreja">
          <dl class="termo-igreja">
            <div>
              <dt>Igreja</dt>
              <dd data-testid="termo-igreja-nome">{{ termo.igreja?.nome?.trim() || "Ainda não informado" }}</dd>
            </div>
            <div>
              <dt>Dúvidas sobre seus dados</dt>
              <dd data-testid="termo-igreja-contato">{{ contato || "Ainda não informado" }}</dd>
            </div>
          </dl>
        </section>

        <article class="termo-consulta-texto" data-testid="termo-texto">
          <div
            v-for="(bloco, b) in blocos"
            :key="b"
            class="termo-bloco"
            :role="bloco.lista ? 'list' : undefined"
          >
            <p
              v-for="(linha, l) in bloco.linhas"
              :key="l"
              class="termo-linha"
              :class="{ 'termo-item': linha.item }"
              :role="bloco.lista ? 'listitem' : undefined"
              data-testid="termo-linha"
            ><template v-if="linha.item"><span class="termo-item-numero">{{ linha.numero }}</span><span>{{ linha.resto }}</span></template><template v-else>{{ linha.texto }}</template></p>
          </div>
        </article>
      </div>
    </LoadingOverlay>
  </div>
</template>

<style scoped>
/* Coluna de leitura: até 760 px, alinhada ao menu, como as outras páginas. */
.termo-consulta-corpo {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 760px;
}

.termo-quadro {
  padding: 14px 16px;
  border: 1px solid var(--ipb-cinza-borda, #e2e2e2);
  border-radius: 10px;
  background: var(--ipb-branco, #fff);
}

.termo-quadro-titulo {
  margin: 0 0 6px;
  font-size: 15px;
}

.termo-quadro-texto {
  margin: 0;
  color: var(--ipb-cinza, #4d4d4d);
}

.termo-aviso-versao {
  color: #8a5b00;
}

.termo-quadro-igreja {
  background: #edf5f0;
  border-color: #d6e7dc;
}

.termo-igreja {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 32px;
  margin: 0;
}

/* Cor sólida no rótulo (antes opacidade), para o contraste não depender do fundo. */
.termo-igreja dt {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.3px;
  color: #4a5a50;
}

.termo-igreja dd {
  margin: 2px 0 0;
  font-weight: 600;
  color: var(--ipb-cinza, #4d4d4d);
  overflow-wrap: anywhere;
}

/* O texto inteiro, sem rolagem interna: a página rola. */
.termo-consulta-texto {
  padding: 20px 22px;
  border: 1px solid var(--ipb-cinza-borda, #e2e2e2);
  border-radius: 10px;
  background: var(--ipb-branco, #fff);
  font-size: 16px;
  line-height: 1.6;
  color: var(--ipb-cinza, #4d4d4d);
  overflow-wrap: anywhere;
}

.termo-bloco + .termo-bloco {
  margin-top: 1em;
}

.termo-linha {
  margin: 0;
  white-space: pre-wrap;
}

/* Lista numerada do texto: o número numa coluna própria e a continuação da linha alinhada
   com o texto do item (recuo pendente). A numeração é a do próprio texto. */
.termo-item {
  display: flex;
}

.termo-item-numero {
  flex: 0 0 1.6em;
}

.termo-bloco[role="list"] .termo-item + .termo-item {
  margin-top: 0.4em;
}

@media (max-width: 768px) {
  .termo-consulta-texto {
    padding: 16px 14px;
  }
}
</style>
