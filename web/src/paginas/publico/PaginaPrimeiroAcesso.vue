<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import {
  ativarPrimeiroAcessoApi,
  validarPrimeiroAcessoApi,
} from "../../aplicacao/servicos/authServico";
import { obterTermoVigente } from "../../aplicacao/servicos/termoServico";
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import type { TermoVigenteVM } from "../../aplicacao/modelos/dtos";

import TermoUsoSigilo from "../../components/termo/TermoUsoSigilo.vue";

import MolduraPublica from "../../components/ui/MolduraPublica.vue";
import FieldError from "../../components/ui/FieldError.vue";
import LegendaObrigatorio from "../../components/ui/LegendaObrigatorio.vue";

import Password from "primevue/password";
import Button from "primevue/button";
import { MENSAGEM_SENHA_ESPACO_NAS_PONTAS, temEspacoNasPontas } from "../../aplicacao/dominio/senha";

const route = useRoute();
const router = useRouter();
const autenticacao = usarAutenticacaoStore();

const token = ref<string>("");

const validando = ref(true);
const conviteValido = ref(false);
const concluido = ref(false);
const salvando = ref(false);

const erro = ref<string>("");
// R2-PB3: o erro de cada campo fica junto dele (antes todos ficavam acima do botão).
const erroSenha = ref("");
const erroConfirmacao = ref("");
const erroTermo = ref("");

const email = ref<string>("");
const nomePessoa = ref<string | null>(null);

const novaSenha = ref<string>("");
const confirmarSenha = ref<string>("");

// RNF 42.1: o aceite do Termo de Uso e Sigilo faz parte da ativação. O token do
// convite identifica a igreja para o cabeçalho do termo (RNF 42.7).
const termo = ref<TermoVigenteVM | null>(null);
const termoCarregando = ref(false);
const termoErro = ref("");
const aceiteTermo = ref(false);

// CSU22: com uma sessão aberta no navegador (por exemplo, o Admin que abre o link que
// acabou de gerar), a página não valida nem ativa o convite: pede para sair antes. Ao
// sair, o convite é validado normalmente; ele não é consumido enquanto isso.
const sessaoAberta = ref(false);
const saindo = ref(false);
const contaConectada = computed(() => autenticacao.emailUsuario || "outra conta");

// Entrega G: na redefinição de acesso (CSU20) a conta já tem o aceite vigente; a
// validação do convite informa isso, a caixa some e a ativação não grava outro aceite.
const aceiteVigente = ref(false);

const podeConcluir = computed(
  () =>
    Boolean(termo.value) &&
    (aceiteVigente.value || aceiteTermo.value) &&
    !salvando.value,
);

function extrairMensagem(e: any, padrao: string): string {
  return e?.response?.data?.mensagem ?? padrao;
}

async function carregarTermo() {
  termoCarregando.value = true;
  termoErro.value = "";
  try {
    termo.value = await obterTermoVigente(token.value);
  } catch (e: any) {
    termoErro.value = extrairMensagem(
      e,
      "Não foi possível carregar o Termo de Uso e Sigilo. Recarregue a página.",
    );
  } finally {
    termoCarregando.value = false;
  }
}

onMounted(async () => {
  const bruto = route.query.token;
  token.value = typeof bruto === "string" ? bruto.trim() : "";

  if (!token.value) {
    erro.value = "O link está incompleto. Volte à mensagem e toque no link inteiro.";
    validando.value = false;
    return;
  }

  if (autenticacao.autenticado) {
    sessaoAberta.value = true;
    validando.value = false;
    return;
  }

  await validarConvite();
});

async function sairEContinuar() {
  saindo.value = true;
  try {
    await autenticacao.sair();
    sessaoAberta.value = false;
    validando.value = true;
    await validarConvite();
  } finally {
    saindo.value = false;
  }
}

function voltarAoSistema() {
  void router.push("/");
}

async function validarConvite() {
  try {
    const dados = await validarPrimeiroAcessoApi(token.value);
    email.value = dados.email;
    nomePessoa.value = dados.nomePessoa;
    aceiteVigente.value = dados.aceiteVigente;
    conviteValido.value = true;
    await carregarTermo();
  } catch (e: any) {
    // R2-PB9: link usado, expirado ou inválido (a API responde 400 ou 404) recebe a frase
    // para o membro. Outro erro (rede, servidor) fica com a mensagem que vier.
    const status = e?.response?.status;
    erro.value =
      status === 400 || status === 404
        ? LINK_SEM_VALOR
        : extrairMensagem(e, "Não foi possível conferir o link. Tente de novo.");
  } finally {
    validando.value = false;
  }
}

const LINK_SEM_VALOR =
  "Este link não vale mais. Ele já foi usado ou passou do prazo. Peça um novo link à secretaria da igreja.";

function validarFormulario(): boolean {
  erroSenha.value = "";
  erroConfirmacao.value = "";
  erroTermo.value = "";
  if (!novaSenha.value.trim()) erroSenha.value = "Informe a nova senha.";
  else if (temEspacoNasPontas(novaSenha.value)) erroSenha.value = MENSAGEM_SENHA_ESPACO_NAS_PONTAS;
  else if (novaSenha.value.length < 6) erroSenha.value = "A senha deve ter no mínimo 6 caracteres.";
  else if (novaSenha.value !== confirmarSenha.value) erroConfirmacao.value = "As senhas não são iguais.";
  if (!termo.value || (!aceiteVigente.value && !aceiteTermo.value))
    erroTermo.value = "É necessário aceitar o Termo de Uso e Sigilo para concluir.";
  return !erroSenha.value && !erroConfirmacao.value && !erroTermo.value;
}

async function definirSenha() {
  erro.value = "";

  if (!validarFormulario()) return;

  salvando.value = true;
  try {
    await ativarPrimeiroAcessoApi({
      Token: token.value,
      NovaSenha: novaSenha.value,
      ...(aceiteVigente.value ? {} : { AceiteTermoVersao: termo.value!.versao }),
    });
    concluido.value = true;
  } catch (e: any) {
    erro.value = extrairMensagem(
      e,
      "Não foi possível definir a senha. Tente novamente.",
    );
  } finally {
    salvando.value = false;
  }
}

function irParaLogin() {
  void router.push("/login");
}
</script>

<template>
  <!-- Revisão de usabilidade (13/12/2026), R2-PB1 a R2-PB4, R2-PB9: fala com o membro (não
       com quem fez o sistema), o e-mail de entrada inteiro como texto, a regra da senha sob
       o campo e o erro junto do campo que errou. -->
  <MolduraPublica :largura="560">
        <div class="login-form-header">
          <h2 class="login-form-titulo">Crie sua senha</h2>
        </div>

        <!-- Sessão aberta no navegador: sair antes de ativar (CSU22) -->
        <div v-if="sessaoAberta" class="login-campos" data-testid="primeiro-acesso-sessao-aberta">
          <p class="saudacao">
            Você está conectado(a) como <strong>{{ contaConectada }}</strong>.
            Para ativar este convite, saia da sua conta antes.
          </p>
          <Button
            label="Sair e ativar o convite"
            icon="pi pi-sign-out"
            class="login-botao"
            data-testid="primeiro-acesso-sair"
            :loading="saindo"
            @click="sairEContinuar"
          />
          <Button
            label="Voltar ao sistema"
            icon="pi pi-arrow-left"
            severity="secondary"
            class="login-botao"
            data-testid="primeiro-acesso-voltar"
            :disabled="saindo"
            @click="voltarAoSistema"
          />
        </div>

        <!-- Validando o convite -->
        <div v-else-if="validando" class="estado-central">
          <i class="pi pi-spin pi-spinner estado-icone"></i>
          <p class="estado-texto">Validando o link...</p>
        </div>

        <!-- Link inválido ou expirado -->
        <div v-else-if="!conviteValido && !concluido" class="login-campos">
          <p class="login-erro">{{ erro }}</p>
          <Button
            label="Ir para o login"
            icon="pi pi-sign-in"
            severity="secondary"
            class="login-botao"
            @click="irParaLogin"
          />
        </div>

        <!-- Senha definida com sucesso -->
        <div v-else-if="concluido" class="estado-central">
          <i class="pi pi-check-circle estado-icone estado-icone-sucesso"></i>
          <p class="estado-titulo" data-testid="primeiro-acesso-sucesso">
            Senha definida com sucesso!
          </p>
          <p class="estado-texto">
            Use o e-mail <strong>{{ email }}</strong> e a senha que você acabou
            de criar para entrar.
          </p>
          <Button
            label="Ir para o login"
            icon="pi pi-sign-in"
            class="login-botao"
            data-testid="primeiro-acesso-ir-login"
            @click="irParaLogin"
          />
        </div>

        <!-- Formulário de definição de senha -->
        <div v-else class="login-campos">
          <p class="saudacao">
            Olá<strong>{{ nomePessoa ? `, ${nomePessoa}` : "" }}</strong>! Crie sua senha para
            entrar no KoinoniaHub, o sistema da Escola Bíblica Dominical da igreja.
          </p>

          <p class="primeiro-acesso-email" data-testid="primeiro-acesso-email">
            Você vai entrar com o e-mail: <strong>{{ email }}</strong>
          </p>

          <LegendaObrigatorio />

          <div class="login-campo">
            <label class="login-label" for="primeiro-acesso-senha">Nova senha *</label>
            <Password
              v-model="novaSenha"
              inputId="primeiro-acesso-senha"
              toggleMask
              :feedback="false"
              :inputStyle="{ width: '100%' }"
              style="width: 100%"
              @keyup.enter="definirSenha"
            />
            <small class="login-dica" data-testid="primeiro-acesso-regra-senha">Mínimo de 6 caracteres.</small>
            <FieldError data-testid="primeiro-acesso-erro-senha" :texto="erroSenha" />
          </div>

          <div class="login-campo">
            <label class="login-label" for="primeiro-acesso-confirmar">Confirmar senha *</label>
            <Password
              v-model="confirmarSenha"
              inputId="primeiro-acesso-confirmar"
              placeholder="Repita a senha"
              toggleMask
              :feedback="false"
              :inputStyle="{ width: '100%' }"
              style="width: 100%"
              @keyup.enter="definirSenha"
            />
            <FieldError data-testid="primeiro-acesso-erro-confirmacao" :texto="erroConfirmacao" />
          </div>

          <TermoUsoSigilo
            v-model="aceiteTermo"
            :termo="termo"
            :carregando="termoCarregando"
            :erro="termoErro"
            :mostrar-botao="false"
            :aceite-dispensado="aceiteVigente"
            aviso-aceite
          />
          <FieldError data-testid="primeiro-acesso-erro-termo" :texto="erroTermo" />

          <small v-if="erro" class="login-erro">{{ erro }}</small>

          <Button
            label="Criar senha"
            icon="pi pi-check"
            class="login-botao"
            data-testid="primeiro-acesso-concluir"
            :loading="salvando"
            :disabled="!podeConcluir"
            @click="definirSenha"
          />

          <small class="login-ajuda">Sua senha é pessoal. Ninguém da igreja consegue ver.</small>
        </div>
  </MolduraPublica>
</template>

<style scoped>

.login-form-header {
  margin-bottom: 32px;
}

.login-form-titulo {
  font-family: var(--font-display, Georgia);
  font-size: 24px;
  font-weight: 700;
  color: var(--ipb-verde-escuro, #1a3b25);
  margin-bottom: 6px;
}

.login-form-subtitulo {
  font-size: 14px;
  color: var(--ipb-cinza-claro, #7a7a7a);
}

.login-campos {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.login-campo {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* R2-PB7: rótulos de 14 px, como nas telas internas. */
.login-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--ipb-cinza, #4d4d4d);
}

.login-input {
  width: 100%;
}

.login-botao {
  width: 100%;
  margin-top: 8px;
  padding: 12px;
  font-size: 15px;
  font-weight: 600;
}

.login-erro {
  color: var(--ipb-erro, #b83232);
  font-size: 13px;
  text-align: center;
}

.login-ajuda {
  font-size: 12px;
  color: var(--ipb-cinza-claro, #7a7a7a);
  text-align: center;
  line-height: 1.5;
}

/* ── Estados: validando / concluído ── */
.saudacao {
  font-size: 14px;
  line-height: 1.55;
  color: var(--ipb-cinza, #4d4d4d);
  margin: 0;
}

.estado-central {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
  padding: 8px 0;
}

.estado-icone {
  font-size: 2rem;
  color: var(--ipb-verde, #234f32);
}

.estado-icone-sucesso {
  font-size: 2.4rem;
  color: var(--ipb-sucesso, #2e7d4a);
}

.estado-titulo {
  font-family: var(--font-display, Georgia);
  font-size: 17px;
  font-weight: 700;
  color: var(--ipb-verde-escuro, #1a3b25);
  margin: 0;
}

.estado-texto {
  font-size: 14px;
  color: var(--ipb-cinza-claro, #7a7a7a);
  line-height: 1.5;
  margin: 0;
}

.primeiro-acesso-email {
  margin: 0;
  font-size: 14px;
  overflow-wrap: anywhere;
  color: var(--ipb-cinza, #4d4d4d);
}

.login-dica {
  font-size: 13px;
  color: var(--ipb-cinza, #4d4d4d);
}

</style>
