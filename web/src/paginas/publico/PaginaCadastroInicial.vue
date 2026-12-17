<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { usarAutenticacaoStore } from "../../aplicacao/armazenamentos/autenticacaoStore";
import { registrarAdminApi } from "../../aplicacao/servicos/authServico";
import { obterTermoVigente } from "../../aplicacao/servicos/termoServico";
import type {
  TermoIgrejaVM,
  TermoVigenteVM,
} from "../../aplicacao/modelos/dtos";

import FieldError from "../../components/ui/FieldError.vue";
import TermoUsoSigilo from "../../components/termo/TermoUsoSigilo.vue";
import { usarFormularioDialogo } from "../../aplicacao/composables/usarFormularioDialogo";

import MolduraPublica from "../../components/ui/MolduraPublica.vue";
import LegendaObrigatorio from "../../components/ui/LegendaObrigatorio.vue";

import InputText from "primevue/inputtext";
import Password from "primevue/password";
import Button from "primevue/button";
import { MENSAGEM_SENHA_ESPACO_NAS_PONTAS, temEspacoNasPontas } from "../../aplicacao/dominio/senha";

const router = useRouter();
const autenticacao = usarAutenticacaoStore();

// CSU01 FA1: validação no mesmo padrão de Meus Dados e Igreja (Corretiva G5). A mensagem
// local fica junto a cada campo, com a chave do campo no DTO da API (`Igreja.Nome`,
// `NomeAdmin`...), e os erros somem ao alterar qualquer campo. A linha geral fica acima do
// botão, no fim de um formulário mais alto que a janela; por isso ela continua visível
// mesmo quando o erro da API já está junto a um campo, para quem clicou em Concluir saber
// que precisa voltar aos campos.
const {
  salvando, erro, executar, errosLocais, limpar, erroDoCampo, semErrosLocais,
} = usarFormularioDialogo();

const avisoLocal = ref("");
const avisoDoFormulario = computed(() => avisoLocal.value || erro.value);

const nomeIgreja = ref<string>("");
const cidade = ref<string>("");
const estado = ref<string>("");
const emailIgreja = ref<string>("");

const nomeAdmin = ref<string>("");
const emailAdmin = ref<string>("");
const senhaAdmin = ref<string>("");

// RNF 42.1: o Termo de Uso e Sigilo é aceito aqui mesmo, antes de criar a igreja
// e o Admin. A igreja ainda não existe, então o cabeçalho do termo (RNF 42.7)
// usa o que está sendo digitado no formulário.
const termo = ref<TermoVigenteVM | null>(null);
const termoCarregando = ref(true);
const termoErro = ref("");
const aceiteTermo = ref(false);

const igrejaDoFormulario = computed<TermoIgrejaVM>(() => ({
  nome: nomeIgreja.value.trim(),
  email: emailIgreja.value.trim() || null,
  telefone: null,
}));

const podeConcluir = computed(
  () => Boolean(termo.value) && aceiteTermo.value && !salvando.value,
);

function limparErrosDoFormulario() {
  limpar();
  avisoLocal.value = "";
}

watch(
  [nomeIgreja, cidade, estado, emailIgreja, nomeAdmin, emailAdmin, senhaAdmin],
  limparErrosDoFormulario,
);

onMounted(async () => {
  try {
    termo.value = await obterTermoVigente();
  } catch (e: any) {
    termoErro.value =
      e?.response?.data?.mensagem ??
      "Não foi possível carregar o Termo de Uso e Sigilo. Recarregue a página.";
  } finally {
    termoCarregando.value = false;
  }
});

function validarLocal(): boolean {
  limpar();

  if (!nomeIgreja.value.trim()) errosLocais["Igreja.Nome"] = "Informe o nome da igreja.";
  if (!nomeAdmin.value.trim()) errosLocais.NomeAdmin = "Informe o nome do administrador.";
  if (!emailAdmin.value.trim()) errosLocais.EmailAdmin = "Informe o e-mail do administrador.";
  if (!senhaAdmin.value) errosLocais.SenhaAdmin = "Informe a senha do administrador.";
  else if (temEspacoNasPontas(senhaAdmin.value)) errosLocais.SenhaAdmin = MENSAGEM_SENHA_ESPACO_NAS_PONTAS;
  else if (senhaAdmin.value.length < 6)
    errosLocais.SenhaAdmin = "A senha deve ter pelo menos 6 caracteres.";

  return semErrosLocais();
}

async function concluirCadastro(): Promise<void> {
  limparErrosDoFormulario();

  if (!validarLocal()) {
    avisoLocal.value = "Corrija os campos destacados.";
    return;
  }

  // Sem o aceite o botão fica desabilitado (CSU01 FA2); a guarda cobre o termo que não carregou.
  if (!termo.value || !aceiteTermo.value) {
    avisoLocal.value = "É necessário aceitar o Termo de Uso e Sigilo para concluir.";
    return;
  }

  await executar(async () => {
    const resposta = await registrarAdminApi({
      Igreja: {
        Nome: nomeIgreja.value.trim(),
        Cidade: cidade.value.trim() || null,
        Estado: estado.value.trim() || null,
        Email: emailIgreja.value.trim() || null,
      },
      EmailAdmin: emailAdmin.value.trim(),
      SenhaAdmin: senhaAdmin.value,
      NomeAdmin: nomeAdmin.value.trim(),
      AceiteTermoVersao: termo.value!.versao,
    });

    // O cookie de sessão já foi gravado pela API; o corpo traz os dados do
    // usuário criado (sem o token, monografia 4.8).
    if (resposta?.UsuarioId || resposta?.usuarioId) {
      autenticacao.entrar(resposta);
      await router.push("/");
      return;
    }

    await router.push("/login");
  }, "Não foi possível concluir o cadastro inicial.");
}
</script>

<template>
  <!-- Revisão de usabilidade (13/12/2026), R2-PB8: diz quem usa a tela, rótulos sem
       repetir o placeholder, dicas sob o e-mail da igreja e a senha, maiúsculas só no início. -->
  <MolduraPublica :largura="560">
        <div class="login-form-header">
          <h2 class="login-form-titulo">Cadastro inicial</h2>
          <p class="login-form-subtitulo" data-testid="cadastro-subtitulo">
            Use esta tela uma vez só, para cadastrar a igreja e a sua conta de administrador. As
            outras pessoas entram depois, pelo link que você gera em Usuários.
          </p>
        </div>

        <div class="login-campos">
          <LegendaObrigatorio />

          <section class="cadastro-secao">
            <h3 class="cadastro-secao-titulo">Dados da igreja</h3>

            <div class="cadastro-grade">
              <div class="login-campo cadastro-largo">
                <label class="login-label" for="cadastro-nome-igreja">Nome da igreja *</label>
                <InputText
                  id="cadastro-nome-igreja"
                  v-model="nomeIgreja"
                  class="login-input"
                  maxlength="200"
                  data-testid="cadastro-nome-igreja"
                />
                <FieldError
                  data-testid="cadastro-nome-igreja-erro"
                  :texto="erroDoCampo('Igreja.Nome')"
                />
              </div>

              <div class="login-campo">
                <label class="login-label" for="cadastro-cidade">Cidade</label>
                <InputText
                  id="cadastro-cidade"
                  v-model="cidade"
                  class="login-input"
                  maxlength="100"
                  data-testid="cadastro-cidade"
                />
                <FieldError
                  data-testid="cadastro-cidade-erro"
                  :texto="erroDoCampo('Igreja.Cidade')"
                />
              </div>

              <div class="login-campo">
                <label class="login-label" for="cadastro-estado">Estado (UF)</label>
                <InputText
                  id="cadastro-estado"
                  v-model="estado"
                  class="login-input"
                  maxlength="2"
                  data-testid="cadastro-estado"
                />
                <FieldError
                  data-testid="cadastro-estado-erro"
                  :texto="erroDoCampo('Igreja.Estado')"
                />
              </div>

              <div class="login-campo cadastro-largo">
                <label class="login-label" for="cadastro-email-igreja">E-mail da igreja</label>
                <InputText
                  id="cadastro-email-igreja"
                  v-model="emailIgreja"
                  class="login-input"
                  maxlength="100"
                  inputmode="email"
                  data-testid="cadastro-email-igreja"
                />
                <small class="login-dica" data-testid="cadastro-email-igreja-dica">
                  Aparece no Termo de Uso como contato para dúvidas sobre dados pessoais.
                </small>
                <FieldError
                  data-testid="cadastro-email-igreja-erro"
                  :texto="erroDoCampo('Igreja.Email')"
                />
              </div>
            </div>
          </section>

          <section class="cadastro-secao">
            <h3 class="cadastro-secao-titulo">Sua conta</h3>

            <div class="cadastro-grade">
              <div class="login-campo cadastro-largo">
                <label class="login-label" for="cadastro-nome-admin">Nome do administrador *</label>
                <InputText
                  id="cadastro-nome-admin"
                  v-model="nomeAdmin"
                  class="login-input"
                  maxlength="200"
                  data-testid="cadastro-nome-admin"
                />
                <FieldError
                  data-testid="cadastro-nome-admin-erro"
                  :texto="erroDoCampo('NomeAdmin')"
                />
              </div>

              <div class="login-campo cadastro-largo">
                <label class="login-label" for="cadastro-email-admin">E-mail do administrador *</label>
                <InputText
                  id="cadastro-email-admin"
                  v-model="emailAdmin"
                  inputmode="email"
                  class="login-input"
                  maxlength="100"
                  data-testid="cadastro-email-admin"
                />
                <FieldError
                  data-testid="cadastro-email-admin-erro"
                  :texto="erroDoCampo('EmailAdmin')"
                />
              </div>

              <div class="login-campo cadastro-largo">
                <label class="login-label" for="cadastro-senha-admin">Senha *</label>
                <Password
                  v-model="senhaAdmin"
                  inputId="cadastro-senha-admin"
                  placeholder="Senha"
                  toggleMask
                  :feedback="false"
                  :inputStyle="{ width: '100%' }"
                  :inputProps="{ maxlength: 100 }"
                  :pt="{ pcInputText: { root: { 'data-testid': 'cadastro-senha-admin' } } }"
                  style="width: 100%"
                />
                <small class="login-dica" data-testid="cadastro-regra-senha">Mínimo de 6 caracteres.</small>
                <FieldError
                  data-testid="cadastro-senha-admin-erro"
                  :texto="erroDoCampo('SenhaAdmin')"
                />
              </div>
            </div>
          </section>

          <section class="cadastro-secao">
            <TermoUsoSigilo
              v-model="aceiteTermo"
              :termo="termo"
              :igreja="igrejaDoFormulario"
              :carregando="termoCarregando"
              :erro="termoErro"
              :mostrar-botao="false"
              aviso-aceite
            />
          </section>

          <small v-if="avisoDoFormulario" class="login-erro" data-testid="cadastro-erro">
            {{ avisoDoFormulario }}
          </small>

          <Button
            label="Concluir cadastro"
            icon="pi pi-check"
            class="login-botao"
            data-testid="cadastro-concluir"
            :loading="salvando"
            :disabled="!podeConcluir"
            @click="concluirCadastro"
          />

          <RouterLink to="/login" class="cadastro-link-login">
            Já tenho conta
          </RouterLink>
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
  min-width: 0;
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

/* ── Seções do cadastro ── */
.cadastro-secao {
  padding: 16px;
  border: 1px solid var(--ipb-cinza-borda, #e2e2e2);
  border-radius: var(--radius-md, 10px);
  background: var(--ipb-cinza-bg, #f7f7f7);
}

.cadastro-secao-titulo {
  font-family: var(--font-display, Georgia);
  font-size: 15px;
  font-weight: 700;
  color: var(--ipb-verde-escuro, #1a3b25);
  margin: 0 0 12px;
}

.cadastro-grade {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}

.cadastro-largo {
  grid-column: 1 / -1;
}

.cadastro-link-login {
  align-self: center;
  font-size: 13px;
  color: var(--ipb-verde, #234f32);
  text-decoration: none;
}

.cadastro-link-login:hover {
  text-decoration: underline;
}

@media (max-width: 768px) {

  .cadastro-secao {
    padding: 12px;
  }
}

.login-dica {
  font-size: 13px;
  color: var(--ipb-cinza, #4d4d4d);
}

</style>
