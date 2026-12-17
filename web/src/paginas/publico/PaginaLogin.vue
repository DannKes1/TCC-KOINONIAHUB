<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import { loginApi } from "../../aplicacao/servicos/authServico";

import FieldError from "../../components/ui/FieldError.vue";
import { firstFieldError } from "../../aplicacao/servicos/apiError";
import { useAsync } from "../../aplicacao/composables/useAsync";

import MolduraPublica from "../../components/ui/MolduraPublica.vue";

import InputText from "primevue/inputtext";
import Password from "primevue/password";
import Button from "primevue/button";

const router = useRouter();
const route = useRoute();
const autenticacao = usarAutenticacaoStore();

const email = ref("");
const senha = ref("");

const { carregando, erro, fieldErrors, run, clearErrors } = useAsync();

function obterRedirectSeguro(): string {
  const q = route.query.redirecionar;
  const destino = typeof q === "string" ? q : "/";
  if (!destino.startsWith("/")) return "/";
  if (destino.startsWith("//")) return "/";
  if (destino.toLowerCase().includes("http")) return "/";
  return destino;
}

async function entrar() {
  clearErrors();
  await run(async () => {
    const dados = await loginApi({ Email: email.value, Senha: senha.value });
    autenticacao.entrar(dados);
    const destino = obterRedirectSeguro();
    await router.push(destino);
  }, "Não foi possível entrar.");
}
</script>

<template>
  <!-- Revisão de usabilidade (13/12/2026), desenho 6.7: login para todos (não só para o
       administrador), orientação para quem esqueceu a senha e para quem entra pela primeira
       vez, rodapé "KoinoniaHub © 2026". A arte da igreja e o slogan não mudam. -->
  <MolduraPublica :largura="400">
        <div class="login-form-header">
          <h2 class="login-form-titulo">Bem-vindo(a)</h2>
          <p class="login-form-subtitulo">Entre com seu e-mail e senha.</p>
        </div>

        <div class="login-campos">
          <div class="login-campo">
            <label class="login-label" for="login-email">E-mail</label>
            <InputText
              id="login-email"
              v-model="email"
              placeholder="seu@email.com"
              class="login-input"
              data-testid="login-email"
              @keyup.enter="entrar"
            />
            <FieldError
              :texto="
                firstFieldError(fieldErrors, 'Email') ||
                firstFieldError(fieldErrors, 'email')
              "
            />
          </div>

          <div class="login-campo">
            <label class="login-label" for="login-senha">Senha</label>
            <Password
              v-model="senha"
              inputId="login-senha"
              placeholder="Sua senha"
              toggleMask
              :feedback="false"
              :inputStyle="{ width: '100%' }"
              style="width: 100%"
              @keyup.enter="entrar"
            />
            <FieldError
              :texto="
                firstFieldError(fieldErrors, 'Senha') ||
                firstFieldError(fieldErrors, 'senha')
              "
            />
          </div>

          <Button
            label="Entrar"
            icon="pi pi-sign-in"
            class="login-botao"
            data-testid="login-entrar"
            :loading="carregando"
            @click="entrar"
          />

          <small v-if="erro" class="login-erro">{{ erro }}</small>

          <p class="login-orientacao" data-testid="login-esqueceu">
            Esqueceu a senha? Fale com a secretaria da igreja para receber um novo link de acesso.
          </p>
          <p class="login-orientacao" data-testid="login-primeira-vez">
            Primeira vez? Abra o link que a secretaria mandou para você criar a senha.
          </p>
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

/* R2-PB7: rótulos de 14 px, como nas telas internas (antes 13 px). */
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

.login-orientacao {
  margin: 0;
  font-size: 14px;
  line-height: 1.45;
  color: var(--ipb-cinza, #4d4d4d);
}

</style>
