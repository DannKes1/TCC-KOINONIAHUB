<script setup lang="ts">
import { onMounted, reactive, ref, watch } from "vue";

import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import FieldError from "../../../components/ui/FieldError.vue";
import BarraAcoesFixa from "../../../components/ui/BarraAcoesFixa.vue";

import { useAsync } from "../../../aplicacao/composables/useAsync";
import { usarFormularioDialogo } from "../../../aplicacao/composables/usarFormularioDialogo";
import { toastSuccess } from "../../../aplicacao/servicos/notificacoes";

import Button from "primevue/button";
import InputText from "primevue/inputtext";

import {
  atualizarIgreja,
  obterIgreja,
} from "../../../aplicacao/servicos/igrejasServico";
import type { IgrejaVM } from "../../../aplicacao/modelos/dtos";

// RF44 / CSU24 — Editar Dados da Igreja. Mesmo layout de Meus Dados: cabeçalho com
// Descartar/Salvar, aviso sobre o canal de contato do termo (RNF 44.5 / 42.7) e os
// cinco campos do requisito. A rota exige Admin (RNF 44.1) e a API confere que o id
// é o da própria igreja (RNF 44.2).
const autenticacao = usarAutenticacaoStore();
const { carregando, erro, run, clearErrors } = useAsync();

// Corretiva G5: erro do salvar no topo do formulário, validação local no campo e limpeza
// ao alterar ficam no composable; a instância da página fica só com a carga dos dados.
const {
  salvando, executar: executarNoFormulario, errosLocais, limpar: limparErrosDoFormulario,
  erroDoCampo, aviso, semErrosLocais, limparAoAlterar,
} = usarFormularioDialogo();

const CAMPOS_DO_FORMULARIO = ["Nome", "Cidade", "Estado", "Email", "Telefone"];
const avisoDoFormulario = aviso(CAMPOS_DO_FORMULARIO);

const dadosOriginais = ref<IgrejaVM | null>(null);

const form = reactive({
  nome: "",
  cidade: "",
  estado: "",
  email: "",
  telefone: "",
});

limparAoAlterar(form);

function popularForm(dados: IgrejaVM) {
  form.nome = dados.nome ?? "";
  form.cidade = dados.cidade ?? "";
  form.estado = dados.estado ?? "";
  form.email = dados.email ?? "";
  form.telefone = dados.telefone ?? "";
}

function limparOuNull(valor: string): string | null {
  const t = valor.trim();
  return t === "" ? null : t;
}

// Mesma higienização do celular em Meus Dados: dígitos e formatação comum.
function sanitizarTelefone(valor: string): string {
  return valor.replace(/[^\d()+\-\s]/g, "");
}

function contarDigitos(valor: string): number {
  return (valor.match(/\d/g) ?? []).length;
}

watch(
  () => form.telefone,
  (v) => {
    const limpo = sanitizarTelefone(v ?? "");
    if (limpo !== v) form.telefone = limpo;
  },
);

watch(
  () => form.estado,
  (v) => {
    const uf = (v ?? "").replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 2);
    if (uf !== v) form.estado = uf;
  },
);

async function carregar() {
  const igrejaId = autenticacao.igrejaId;
  if (!igrejaId) {
    erro.value = "Sessão sem igreja vinculada. Entre novamente.";
    return;
  }

  await run(async () => {
    const dados = await obterIgreja(igrejaId);
    dadosOriginais.value = dados;
    popularForm(dados);
  }, "Não foi possível carregar os dados da igreja.");
}

function validarFormulario(): boolean {
  limparErrosDoFormulario();

  if (!form.nome.trim()) errosLocais.Nome = "Informe o nome da igreja.";

  const telDigitos = contarDigitos(form.telefone);
  if (telDigitos > 0 && (telDigitos < 8 || telDigitos > 11)) {
    errosLocais.Telefone = "Telefone inválido. Informe DDD + número (8 a 11 dígitos).";
  }

  return semErrosLocais();
}

async function salvar() {
  if (!validarFormulario()) return;

  const igrejaId = autenticacao.igrejaId;
  if (!igrejaId) return;

  await executarNoFormulario(async () => {
    const atualizada = await atualizarIgreja(igrejaId, {
      Nome: form.nome.trim(),
      Cidade: limparOuNull(form.cidade),
      Estado: limparOuNull(form.estado),
      Email: limparOuNull(form.email),
      Telefone: limparOuNull(form.telefone),
    });

    dadosOriginais.value = atualizada;
    popularForm(atualizada);
    toastSuccess(
      "Os dados da igreja foram atualizados. O Termo de Uso e Sigilo passa a exibir o novo contato.",
      "Salvo",
    );
  }, "Não foi possível salvar os dados da igreja.");
}

function descartarAlteracoes() {
  if (dadosOriginais.value) {
    popularForm(dadosOriginais.value);
    clearErrors();
    limparErrosDoFormulario();
  }
}

onMounted(carregar);
</script>

<template>
  <!-- Revisão de usabilidade (13/12/2026): formulário com até 920 px numa grade só (R2-LG1),
       Descartar e Salvar na barra fixa de baixo (FD1) e o aviso do termo mais curto (FD2). -->
  <div class="page-container pagina-formulario pagina-igreja">
    <PageHeader
      titulo="Igreja"
      subtitulo="Dados cadastrais da igreja e canal de contato do Termo de Uso e Sigilo"
    />

    <InlineMessage :texto="erro" tipo="erro" />

    <InlineMessage
      texto="O e-mail e o telefone abaixo aparecem no Termo de Uso e Sigilo como contato para assuntos de dados pessoais. Mudar estes dados não afeta os aceites já registrados."
      tipo="info"
      data-testid="igreja-aviso-termo"
    />

    <LoadingOverlay :loading="carregando" texto="Carregando dados da igreja...">
      <InlineMessage
        :texto="avisoDoFormulario"
        tipo="erro"
        data-testid="igreja-formulario-erro"
      />

      <div class="igreja-grade">
        <h3 class="igreja-secao">Dados da igreja</h3>

        <div class="igreja-campo igreja-campo-inteiro">
          <label for="igreja-nome">Nome *</label>
          <InputText
            id="igreja-nome"
            v-model="form.nome"
            data-testid="igreja-nome"
            maxlength="200"
            placeholder="Nome da igreja"
          />
          <FieldError
            data-testid="igreja-nome-erro"
            :texto="erroDoCampo('Nome', 'nome')"
          />
        </div>

        <div class="igreja-campo igreja-campo-cidade">
          <label for="igreja-cidade">Cidade</label>
          <InputText
            id="igreja-cidade"
            v-model="form.cidade"
            data-testid="igreja-cidade"
            maxlength="100"
          />
          <FieldError :texto="erroDoCampo('Cidade', 'cidade')" />
        </div>

        <div class="igreja-campo igreja-campo-uf">
          <label for="igreja-estado">UF</label>
          <InputText
            id="igreja-estado"
            v-model="form.estado"
            data-testid="igreja-estado"
            maxlength="2"
            placeholder="UF"
          />
          <FieldError :texto="erroDoCampo('Estado', 'estado')" />
        </div>

        <h3 class="igreja-secao">Contato</h3>

        <div class="igreja-campo igreja-campo-metade">
          <label for="igreja-email">E-mail</label>
          <InputText
            id="igreja-email"
            v-model="form.email"
            type="email"
            data-testid="igreja-email"
            maxlength="100"
            placeholder="contato@igreja.org"
          />
          <FieldError :texto="erroDoCampo('Email', 'email')" />
        </div>

        <div class="igreja-campo igreja-campo-metade">
          <label for="igreja-telefone">Telefone</label>
          <InputText
            id="igreja-telefone"
            v-model="form.telefone"
            data-testid="igreja-telefone"
            maxlength="20"
            placeholder="(00) 00000-0000"
          />
          <FieldError
            data-testid="igreja-telefone-erro"
            :texto="erroDoCampo('Telefone', 'telefone')"
          />
        </div>
      </div>

      <p
        v-if="dadosOriginais?.atualizadoEm"
        style="margin-top: 14px; font-size: 12px; opacity: 0.7"
      >
        Última atualização:
        {{ new Date(dadosOriginais.atualizadoEm).toLocaleString("pt-BR") }}
      </p>
    </LoadingOverlay>

    <BarraAcoesFixa rotulo="Ações de Igreja" larguraConteudo="920px">
      <Button
        label="Descartar"
        icon="pi pi-undo"
        severity="secondary"
        outlined
        :disabled="salvando || carregando || !dadosOriginais"
        @click="descartarAlteracoes"
      />
      <Button
        label="Salvar"
        icon="pi pi-check"
        class="acao-principal"
        data-testid="igreja-salvar"
        :loading="salvando"
        :disabled="carregando || !dadosOriginais"
        @click="salvar"
      />
    </BarraAcoesFixa>
  </div>
</template>

<style scoped>
.pagina-igreja {
  flex: 1 0 auto;
}

.pagina-igreja > :not(.barra-acoes-fixa) {
  max-width: 920px;
}

/* R2-LG1: uma grade de seis colunas para o formulário inteiro: Nome na linha toda, Cidade
   (2/3) e UF (1/3), E-mail e Telefone (metade cada). Antes eram três grades diferentes. */
.igreja-grade {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 14px;
}

.igreja-secao {
  grid-column: 1 / -1;
  margin: 10px 0 -6px;
}

.igreja-campo {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.igreja-campo-inteiro {
  grid-column: span 6;
}

.igreja-campo-cidade {
  grid-column: span 4;
}

.igreja-campo-uf {
  grid-column: span 2;
}

.igreja-campo-metade {
  grid-column: span 3;
}

@media (max-width: 575.98px) {
  .igreja-campo-metade {
    grid-column: span 6;
  }
}
</style>
