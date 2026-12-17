<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import Button from "primevue/button";

import TermoUsoSigilo from "../../components/termo/TermoUsoSigilo.vue";
import MolduraPublica from "../../components/ui/MolduraPublica.vue";
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import {
  aceitarTermo,
  obterTermoVigente,
} from "../../aplicacao/servicos/termoServico";
import type { TermoVigenteVM } from "../../aplicacao/modelos/dtos";
import { toastSuccess } from "../../aplicacao/servicos/notificacoes";

// RNF 2.5 / 13.4 (CSU02, fluxo alternativo): conta autenticada sem aceite da
// versão vigente só pode aceitar o termo ou sair. A guarda de rotas e o filtro
// global da API garantem que nada mais funcione antes disso.
const route = useRoute();
const router = useRouter();
const autenticacao = usarAutenticacaoStore();

const termo = ref<TermoVigenteVM | null>(null);
const carregando = ref(true);
const salvando = ref(false);
const erroCarregamento = ref("");
const erroAceite = ref("");
const aceito = ref(false);

function obterRedirectSeguro(): string {
  const q = route.query.redirecionar;
  const destino = typeof q === "string" ? q : "/";
  if (!destino.startsWith("/")) return "/";
  if (destino.startsWith("//")) return "/";
  if (destino.toLowerCase().includes("http")) return "/";
  if (destino.startsWith("/termo")) return "/";
  return destino;
}

onMounted(async () => {
  try {
    termo.value = await obterTermoVigente();
  } catch (e: any) {
    erroCarregamento.value =
      e?.response?.data?.mensagem ??
      "Não foi possível carregar o Termo de Uso e Sigilo. Tente novamente.";
  } finally {
    carregando.value = false;
  }
});

async function aceitar(versao: string) {
  erroAceite.value = "";
  salvando.value = true;
  try {
    await aceitarTermo(versao);
    autenticacao.marcarTermoPendente(false);
    toastSuccess("Termo de Uso e Sigilo aceito.", "Obrigado");
    await router.push(obterRedirectSeguro());
  } catch (e: any) {
    erroAceite.value =
      e?.response?.data?.mensagem ??
      "Não foi possível registrar o aceite. Tente novamente.";
  } finally {
    salvando.value = false;
  }
}

async function sair() {
  await autenticacao.sair();
  await router.push("/login");
}

</script>

<template>
  <!-- Revisão de usabilidade (13/12/2026), R2-PB4 e R2-PB10: a mesma moldura das outras
       telas públicas (antes um cartão único de 760 px, com outra marca), a frase curta no
       lugar do aviso âmbar, o aviso sob a caixa (antes o botão ficava desabilitado sem
       explicação) e "Conectado como" com Sair no rodapé do cartão. -->
  <!-- Testes manuais das telas 8 a 11 (16/12/2026): esta tela é só a do aceite pendente. A
       consulta de quem já aceitou fica em /meus-dados/termo, dentro do sistema (a guarda leva
       para lá). -->
  <MolduraPublica :largura="560">
    <div class="termo-conteudo">
      <p class="termo-frase" data-testid="termo-frase">
        Antes de continuar, leia e aceite o Termo de Uso e Sigilo.
      </p>

      <TermoUsoSigilo
        v-model="aceito"
        :termo="termo"
        :carregando="carregando"
        :erro="erroCarregamento"
        :salvando="salvando"
        aviso-aceite
        @aceitar="aceitar"
      />

      <small v-if="erroAceite" class="termo-erro">{{ erroAceite }}</small>

      <div class="termo-conta">
        <span>Conectado como <strong>{{ autenticacao.emailUsuario }}</strong></span>
        <div class="termo-acoes">
          <Button
            label="Sair"
            icon="pi pi-sign-out"
            severity="secondary"
            text
            data-testid="termo-sair"
            :disabled="salvando"
            @click="sair"
          />
        </div>
      </div>
    </div>
  </MolduraPublica>
</template>

<style scoped>
.termo-conteudo {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.termo-frase {
  margin: 0;
  font-size: 15px;
  line-height: 1.5;
  color: #222;
}

.termo-erro {
  color: var(--ipb-erro, #b83232);
  font-size: 13px;
}

.termo-conta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 12px;
  border-top: 1px solid var(--ipb-cinza-borda, #e2e2e2);
  font-size: 13px;
  color: var(--ipb-cinza, #4d4d4d);
  overflow-wrap: anywhere;
}

.termo-acoes {
  display: flex;
  gap: 8px;
}
</style>
