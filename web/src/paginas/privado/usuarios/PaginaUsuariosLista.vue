<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { usarFiltrosNaUrl, campoOpcao } from "../../../aplicacao/composables/usarFiltrosNaUrl";

import PageHeader from "../../../components/ui/PageHeader.vue";
import InlineMessage from "../../../components/ui/InlineMessage.vue";
import LoadingOverlay from "../../../components/ui/LoadingOverplay.vue";
import FieldError from "../../../components/ui/FieldError.vue";
import CartaoItem from "../../../components/ui/CartaoItem.vue";
import MenuAcoes from "../../../components/ui/MenuAcoes.vue";
import LegendaObrigatorio from "../../../components/ui/LegendaObrigatorio.vue";
import { usarTelaCompacta } from "../../../aplicacao/composables/usarTelaCompacta";
import { usarMostrarMais } from "../../../aplicacao/composables/usarMostrarMais";
import type { MenuItem } from "primevue/menuitem";
import { useConfirm } from "primevue/useconfirm";

import { useAsync } from "../../../aplicacao/composables/useAsync";
import { usarFormularioDialogo } from "../../../aplicacao/composables/usarFormularioDialogo";

import { confirmarAsync, toastSuccess } from "../../../aplicacao/servicos/notificacoes";


import { usarAutenticacaoStore } from "../../../aplicacao/armazenamentos/autenticacaoStore";

import { listarPessoas } from "../../../aplicacao/servicos/pessoasServico";
import {
  listarUsuarios,
  criarUsuario,
  atualizarUsuario,
  gerarConviteUsuario,
} from "../../../aplicacao/servicos/usuariosServico";
import { contaJaTemSenha, resumirAcessoUsuario } from "../../../aplicacao/dominio/termoUsuario";
import { descricaoPerfil, rotuloPerfil } from "../../../aplicacao/dominio/perfis";

import type { PessoaVM, UsuarioVM } from "../../../aplicacao/modelos/dtos";

import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Dropdown from "primevue/dropdown";
import InputText from "primevue/inputtext";
import Password from "primevue/password";
import Tag from "primevue/tag";
import Checkbox from "primevue/checkbox";
import { MENSAGEM_SENHA_ESPACO_NAS_PONTAS, temEspacoNasPontas } from "../../../aplicacao/dominio/senha";

const autenticacao = usarAutenticacaoStore();
const confirm = useConfirm();
const { carregando, erro, run, clearErrors } = useAsync();
const compacta = usarTelaCompacta();

// Corretiva G5: erro do salvar dentro do diálogo, validação local no campo e limpeza ao
// fechar ou alterar ficam no composable (antes o bloco se repetia em cada página).
const {
  salvando, executar: executarNoDialogo, errosLocais, limpar: limparErrosDoDialogo,
  erroDoCampo, aviso, semErrosLocais, limparAoFechar, limparAoAlterar,
} = usarFormularioDialogo();

const usuarios = ref<UsuarioVM[]>([]);
const pessoas = ref<PessoaVM[]>([]);

const busca = ref("");
const filtroPerfil = ref<string | null>(null);
// Entrega G: a lista abre com as contas ativas; "Todos" é escolha explícita (limpar).
const filtroAtivo = ref<string | null>("true");

const dialogCriacaoAberto = ref(false);
const dialogEdicaoAberto = ref(false);
const dialogConviteAberto = ref(false);

const editandoUsuario = ref<UsuarioVM | null>(null);

// Dados do convite exibidos após a criação/geração (o token só aparece agora).
// `redefinicao`: a conta já tinha senha (a antiga vale até a pessoa criar a nova).
const conviteAtual = ref<{
  nomePessoa: string | null;
  email: string;
  link: string;
  expiraEm: string | null;
  redefinicao: boolean;
} | null>(null);

// Decisão I: ao fechar o link sem copiar nem mandar pelo WhatsApp, só um aviso na tela
// (sem segundo diálogo). Some ao gerar outro link.
const linkUsado = ref(false);
const avisoLinkNaoEnviado = ref("");
watch(dialogConviteAberto, (aberto) => {
  if (aberto || !conviteAtual.value) return;
  if (!linkUsado.value) {
    const nome = conviteAtual.value.nomePessoa ?? conviteAtual.value.email;
    avisoLinkNaoEnviado.value = `O link de acesso de ${nome} não foi copiado nem enviado. Se a pessoa precisar, gere outro em Gerar link de acesso.`;
  }
});

const opcoesPerfil = [
  { label: "Admin", value: "Admin" },
  { label: "Pastor", value: "Pastor" },
  { label: "Superintendente", value: "Superintendente" },
  { label: "Professor", value: "Professor" },
  { label: rotuloPerfil("Usuario"), value: "Usuario" },
];

const opcoesStatus = [
  { label: "Ativos", value: "true" },
  { label: "Inativos", value: "false" },
];

// Quarto grupo: perfil e situação ficam na URL (?perfil=, ?situacao=); a busca, que pode
// conter nome ou e-mail, não.
usarFiltrosNaUrl({
  perfil: campoOpcao<string | null>(
    filtroPerfil,
    { admin: "Admin", pastor: "Pastor", superintendente: "Superintendente", professor: "Professor", usuario: "Usuario" },
    null,
  ),
  situacao: campoOpcao<string | null>(filtroAtivo, { ativos: "true", inativos: "false", todos: null }, "true"),
});

const formularioCriacao = reactive({
  pessoaId: null as number | null,
  email: "",
  senha: "",
  perfil: "Usuario",
  // false = gera convite (a própria pessoa define a senha pelo link);
  // true  = fluxo antigo (o admin digita a senha inicial).
  definirSenhaManual: false,
});

const formularioEdicao = reactive({
  email: "",
  perfil: "Usuario",
  ativo: true,
});

// Campos com FieldError em cada diálogo: um erro da API fora deles vai para o aviso.
const CAMPOS_CRIACAO = ["PessoaId", "Email", "Perfil", "Senha"];
const CAMPOS_EDICAO = ["Email", "Perfil", "Ativo"];

const avisoCriacao = aviso(CAMPOS_CRIACAO);
const avisoEdicao = aviso(CAMPOS_EDICAO);

limparAoFechar(dialogCriacaoAberto, dialogEdicaoAberto);
limparAoAlterar(formularioCriacao, formularioEdicao);

// Corretiva G2 (RNF 13.5): ao escolher a pessoa, o e-mail dela vem preenchido (editável);
// ao salvar, o cadastro da pessoa fica com o e-mail da conta.
watch(
  () => formularioCriacao.pessoaId,
  (id) => {
    const pessoa = pessoas.value.find((p) => p.id === id);
    formularioCriacao.email = pessoa?.email ?? "";
  },
);

// Mesma regra do [EmailAddress] da API: um único "@", fora das pontas.
function emailValido(valor: string) {
  return /^[^@\s]+@[^@\s]+$/.test(valor.trim());
}

function limparCriacao() {
  formularioCriacao.pessoaId = null;
  formularioCriacao.email = "";
  formularioCriacao.senha = "";
  formularioCriacao.perfil = "Usuario";
  formularioCriacao.definirSenhaManual = false;
}

function abrirNovo() {
  clearErrors();
  limparErrosDoDialogo();
  limparCriacao();
  dialogCriacaoAberto.value = true;
}

function abrirEdicao(usuario: UsuarioVM) {
  clearErrors();
  limparErrosDoDialogo();
  editandoUsuario.value = usuario;
  formularioEdicao.email = usuario.email;
  formularioEdicao.perfil = usuario.perfil || "Usuario";
  formularioEdicao.ativo = Boolean(usuario.ativo);
  dialogEdicaoAberto.value = true;
}

async function carregarDados() {
  await run(async () => {
    const [usuariosCarregados, pessoasCarregadas] = await Promise.all([
      listarUsuarios(),
      listarPessoas(),
    ]);

    usuarios.value = usuariosCarregados;
    pessoas.value = pessoasCarregadas;
  }, "Não foi possível carregar os usuários.");
}

const pessoasDisponiveis = computed(() => {
  const idsJaVinculados = new Set(
    usuarios.value
      .map((u) => u.pessoaId)
      .filter((id): id is number => typeof id === "number" && id > 0),
  );

  return [...pessoas.value]
    .filter((p) => !idsJaVinculados.has(p.id))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
});

const usuariosFiltrados = computed(() => {
  const termo = busca.value.trim().toLowerCase();
  const perfil = String(filtroPerfil.value ?? "")
    .trim()
    .toLowerCase();
  const ativo = filtroAtivo.value;

  return usuarios.value.filter((usuario) => {
    const bateBusca =
      !termo ||
      usuario.email.toLowerCase().includes(termo) ||
      String(usuario.nomePessoa ?? "")
        .toLowerCase()
        .includes(termo);

    const batePerfil =
      !perfil || String(usuario.perfil ?? "").toLowerCase() === perfil;

    const bateAtivo =
      ativo === null ||
      ativo === "" ||
      String(Boolean(usuario.ativo)) === ativo;

    return bateBusca && batePerfil && bateAtivo;
  }).sort((a, b) => String(a.nomePessoa ?? a.email).localeCompare(String(b.nomePessoa ?? b.email), "pt-BR"));
});

const {
  visiveis: usuariosVisiveis,
  restantes: usuariosRestantes,
  rotulo: usuariosRotulo,
  mostrarMais,
} = usarMostrarMais(usuariosFiltrados, 10);

// Revisão de usabilidade (US1, 6.4): "Editar" com rótulo e o ⋮ com "Gerar link de acesso"
// (antes um avião azul só com ícone, que gerava o link direto).
function itensAcoes(usuario: UsuarioVM): MenuItem[] {
  return [
    {
      label: "Gerar link de acesso",
      icon: "pi pi-link",
      testid: "usuario-convite",
      visible: usuario.ativo,
      command: () => confirmarGerarConvite(usuario),
    },
  ];
}

function acessoDoUsuario(usuario: UsuarioVM) {
  return resumirAcessoUsuario(usuario);
}

function validarCriacao(): boolean {
  limparErrosDoDialogo();

  if (!formularioCriacao.pessoaId) {
    errosLocais.PessoaId = "Selecione a pessoa que será vinculada ao usuário.";
  }

  if (!emailValido(formularioCriacao.email)) {
    errosLocais.Email = "Informe um e-mail de acesso válido.";
  }

  if (formularioCriacao.definirSenhaManual) {
    if (!formularioCriacao.senha.trim()) {
      errosLocais.Senha = "Informe a senha inicial do usuário.";
    } else if (temEspacoNasPontas(formularioCriacao.senha)) {
      errosLocais.Senha = MENSAGEM_SENHA_ESPACO_NAS_PONTAS;
    } else if (formularioCriacao.senha.length < 6) {
      errosLocais.Senha = "A senha deve ter no mínimo 6 caracteres.";
    }
  }

  return semErrosLocais();
}

function validarEdicao(): boolean {
  limparErrosDoDialogo();

  if (!formularioEdicao.perfil.trim()) {
    errosLocais.Perfil = "Informe o perfil do usuário.";
  }

  if (!emailValido(formularioEdicao.email)) {
    errosLocais.Email = "Informe um e-mail de acesso válido.";
  }

  if (
    editandoUsuario.value &&
    editandoUsuario.value.id === autenticacao.usuarioId &&
    !formularioEdicao.ativo
  ) {
    errosLocais.Ativo = "Você não pode inativar a sua própria conta.";
  }

  return semErrosLocais();
}

function textoOuNull(valor?: string | null) {
  const texto = String(valor ?? "").trim();
  return texto || null;
}

// Etiqueta de perfil com uma cor por perfil (ajuste de 14/12/2026: todas cinza não deixavam
// distinguir Admin, Professor e Usuário). Professor no verde das outras telas (Minhas Turmas,
// Painel). O Admin fica escuro, não vermelho: o vermelho é a cor de erro e de Ausente.
function severityPerfil(perfil: string) {
  const valor = String(perfil || "").toLowerCase();
  if (valor === "admin") return "contrast";
  if (valor === "pastor") return "warn";
  if (valor === "superintendente") return "info";
  if (valor === "professor") return "success";
  return "secondary";
}

// ---------- Convite de primeiro acesso / Redefinir acesso (RF39, RF15) ----------

function montarLinkConvite(token: string) {
  return `${window.location.origin}/primeiro-acesso?token=${token}`;
}

function formatarDataConvite(valor: string | null) {
  if (!valor) return "";
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "";
  return data.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function abrirDialogConvite(dados: {
  nomePessoa: string | null;
  email: string;
  token: string;
  expiraEm: string | null;
  redefinicao: boolean;
}) {
  conviteAtual.value = {
    nomePessoa: dados.nomePessoa,
    email: dados.email,
    link: montarLinkConvite(dados.token),
    expiraEm: dados.expiraEm,
    redefinicao: dados.redefinicao,
  };
  linkUsado.value = false;
  avisoLinkNaoEnviado.value = "";
  dialogConviteAberto.value = true;
}

async function copiarLinkConvite() {
  const link = conviteAtual.value?.link ?? "";
  if (!link) return;

  linkUsado.value = true;
  try {
    await navigator.clipboard.writeText(link);
    toastSuccess("Link copiado para a área de transferência.", "Copiado");
  } catch {
    // Fallback para navegadores sem permissão de clipboard.
    const campo = document.createElement("textarea");
    campo.value = link;
    document.body.appendChild(campo);
    campo.select();
    document.execCommand("copy");
    campo.remove();
    toastSuccess("Link copiado para a área de transferência.", "Copiado");
  }
}

function abrirWhatsAppConvite() {
  const convite = conviteAtual.value;
  if (!convite) return;

  linkUsado.value = true;
  const nome = convite.nomePessoa ? `, ${convite.nomePessoa}` : "";
  const validade = formatarDataConvite(convite.expiraEm);

  // R2-CV2: a mesma mensagem serve à conta nova e à redefinição (antes dizia "foi criado"
  // também quando a conta já existia).
  const mensagem =
    `Olá${nome}! Este é o seu link para entrar no KoinoniaHub, o sistema da Escola Bíblica Dominical da igreja. ` +
    `Abra o link, crie sua senha e aceite o Termo de Uso. Depois entre com o e-mail ${convite.email}.` +
    (validade ? ` O link vale até ${validade}:` : "") +
    `\n${convite.link}`;

  window.open(`https://wa.me/?text=${encodeURIComponent(mensagem)}`, "_blank");
}

// "Redefinir acesso" (CSU20): gera um novo convite de uso único, que invalida o
// anterior; a senha atual continua válida até a pessoa definir a nova pelo link.
// O administrador nunca digita a senha de outro usuário (RNF 15.3).
// Decisão I (R2-CV3): confirmar antes, porque o link mandado antes deixa de funcionar
// (RNF 15.2, 39.4).
function confirmarGerarConvite(usuario: UsuarioVM) {
  const nome = usuario.nomePessoa ?? usuario.email;
  confirm.require({
    header: usuario.convitePendente ? "Gerar novo link" : "Gerar link de acesso",
    message: usuario.convitePendente
      ? `Gerar um novo link para ${nome}? O link mandado antes deixa de funcionar.`
      : `Gerar um link para ${nome} criar uma nova senha? A senha atual continua valendo até lá.`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: usuario.convitePendente ? "Gerar novo link" : "Gerar link",
    rejectLabel: "Cancelar",
    accept: () => gerarConvite(usuario),
  });
}

async function gerarConvite(usuario: UsuarioVM) {
  await run(async () => {
    const convite = await gerarConviteUsuario(usuario.id);

    abrirDialogConvite({
      nomePessoa: convite.nomePessoa ?? usuario.nomePessoa,
      email: convite.email || usuario.email,
      token: convite.token,
      expiraEm: convite.expiraEm,
      redefinicao: contaJaTemSenha(usuario),
    });

    await carregarDados();
  }, "Não foi possível gerar o convite.");
}

// ------------------------------------------------

async function salvarNovo() {
  if (!validarCriacao()) return;

  await executarNoDialogo(async () => {
    const criado = await criarUsuario({
      PessoaId: Number(formularioCriacao.pessoaId),
      Email: textoOuNull(formularioCriacao.email),
      Senha: formularioCriacao.definirSenhaManual
        ? formularioCriacao.senha
        : null,
      Perfil: formularioCriacao.perfil.trim(),
    });

    dialogCriacaoAberto.value = false;

    if (criado.conviteToken) {
      toastSuccess("Usuário criado. Mande o link para a pessoa criar a senha.", "Criado");
      abrirDialogConvite({
        nomePessoa: criado.nomePessoa,
        email: criado.email,
        token: criado.conviteToken,
        expiraEm: criado.conviteExpiraEm,
        redefinicao: false,
      });
    } else {
      toastSuccess("Usuário criado com sucesso.", "Criado");
    }

    await carregarDados();
  }, "Não foi possível criar o usuário.");
}

// Decisão do autor de 15/12/2026, regra dos diálogos de Editar: passar o Status de Ativo para
// Inativo pede confirmação. Cancelar deixa o diálogo aberto, sem gravar.
function confirmarInativacaoNoEditar(usuario: UsuarioVM): Promise<boolean> {
  if (!usuario.ativo || formularioEdicao.ativo) return Promise.resolve(true);
  return confirmarAsync(confirm, {
    header: "Inativar conta",
    message: `Deseja inativar a conta de ${usuario.nomePessoa ?? usuario.email}? A pessoa deixa de entrar no sistema.`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Inativar",
    rejectLabel: "Cancelar",
  });
}

async function salvarEdicao() {
  if (!validarEdicao()) return;

  const usuario = editandoUsuario.value;
  if (!usuario) return;
  if (!(await confirmarInativacaoNoEditar(usuario))) return;

  // Corretiva G2 (RF14): o e-mail só vai quando muda; a API sincroniza o cadastro da
  // pessoa e cancela um convite pendente.
  const emailNovo = formularioEdicao.email.trim().toLowerCase();
  const emailMudou = emailNovo !== usuario.email.trim().toLowerCase();

  await executarNoDialogo(async () => {
    await atualizarUsuario(usuario.id, {
      Perfil: formularioEdicao.perfil.trim(),
      Ativo: Boolean(formularioEdicao.ativo),
      ...(emailMudou ? { Email: emailNovo } : {}),
    });

    toastSuccess("Usuário atualizado com sucesso.", "Salvo");
    dialogEdicaoAberto.value = false;
    await carregarDados();
  }, "Não foi possível atualizar o usuário.");
}

onMounted(carregarDados);
</script>

<template>
  <div class="page-container">
    <PageHeader titulo="Usuários" subtitulo="Contas de acesso ao sistema">
      <template #acoes>
        <Button label="Novo usuário" icon="pi pi-plus" data-testid="usuario-novo" @click="abrirNovo" />
        <Button
          :label="compacta ? undefined : 'Recarregar'"
          icon="pi pi-refresh"
          severity="secondary"
          :outlined="compacta"
          aria-label="Recarregar"
          :loading="carregando"
          @click="carregarDados"
        />
      </template>
    </PageHeader>

    <InlineMessage :texto="erro" tipo="erro" />
    <InlineMessage
      :texto="avisoLinkNaoEnviado"
      tipo="aviso"
      data-testid="usuario-link-nao-enviado"
    />

    <!-- US2: uma frase em cinza no lugar do parágrafo azul. A frase da senha foi para o
         diálogo do link (RNF 15.3). -->
    <InlineMessage
      texto="Cada usuário é ligado a uma pessoa já cadastrada. A própria pessoa cria a senha pelo link de acesso."
      tipo="info"
    />

    <div class="usuarios-filtros">
      <div style="display: flex; flex-direction: column; gap: 6px">
        <label for="usuario-filtro-busca">Buscar</label>
        <InputText
          id="usuario-filtro-busca"
          v-model="busca"
          placeholder="Buscar por nome ou e-mail"
        />
      </div>

      <div style="display: flex; flex-direction: column; gap: 6px">
        <label id="usuario-filtro-perfil-rotulo" for="usuario-filtro-perfil">Perfil</label>
        <Dropdown
          v-model="filtroPerfil"
          labelId="usuario-filtro-perfil"
          ariaLabelledby="usuario-filtro-perfil-rotulo"
          :options="opcoesPerfil"
          optionLabel="label"
          optionValue="value"
          showClear
          placeholder="Todos"
        />
      </div>

      <div style="display: flex; flex-direction: column; gap: 6px">
        <label id="usuario-filtro-status-rotulo" for="usuario-filtro-status">Situação</label>
        <Dropdown
          v-model="filtroAtivo"
          labelId="usuario-filtro-status"
          ariaLabelledby="usuario-filtro-status-rotulo"
          :options="opcoesStatus"
          optionLabel="label"
          optionValue="value"
          showClear
          placeholder="Todos"
        />
      </div>
    </div>

    <LoadingOverlay :loading="carregando" texto="Carregando usuários...">
      <!-- Celular: cartões (US1). Antes Perfil, Termo e as ações ficavam fora da tela. -->
      <div v-if="compacta" class="lista-cartoes" data-testid="usuarios-cartoes">
        <CartaoItem
          v-for="usuario in usuariosVisiveis"
          :key="usuario.id"
          :titulo="usuario.nomePessoa ?? usuario.email"
          data-testid="usuario-cartao"
        >
          <template #chips>
            <Tag :value="rotuloPerfil(usuario.perfil)" :severity="severityPerfil(usuario.perfil)" />
            <Tag
              v-if="acessoDoUsuario(usuario).etiqueta"
              :value="acessoDoUsuario(usuario).etiqueta!.texto"
              :severity="acessoDoUsuario(usuario).etiqueta!.severidade"
              data-testid="usuario-acesso-etiqueta"
            />
          </template>
          <template #meta>
            <span class="usuario-email">{{ usuario.email }}</span>
            <template v-if="acessoDoUsuario(usuario).aceite">
              <br /><span data-testid="usuario-termo-data">{{ acessoDoUsuario(usuario).aceite }}</span>
            </template>
          </template>
          <template #acoes>
            <Button
              label="Editar"
              icon="pi pi-pencil"
              severity="secondary"
              outlined
              class="acao-principal"
              :disabled="carregando"
              data-testid="usuario-editar"
              @click="abrirEdicao(usuario)"
            />
            <MenuAcoes
              :itens="itensAcoes(usuario)"
              :rotulo="`Mais ações de ${usuario.nomePessoa ?? usuario.email}`"
              :desabilitado="carregando"
            />
          </template>
        </CartaoItem>

        <p v-if="!carregando && usuariosVisiveis.length === 0" class="lista-vazia">
          Nenhum usuário encontrado para os filtros aplicados.
        </p>

        <Button
          v-if="usuariosRestantes > 0"
          :label="usuariosRotulo"
          severity="secondary"
          text
          class="mostrar-mais"
          data-testid="usuarios-mostrar-mais"
          @click="mostrarMais"
        />
      </div>

      <!-- Computador (6.4): Pessoa com o e-mail embaixo, Perfil neutro, Acesso com uma
           etiqueta só e a linha do aceite (RNF 43.1), "Editar" e o ⋮. -->
      <DataTable
        v-else
        :value="usuariosFiltrados"
        paginator
        :alwaysShowPaginator="false"
        :rows="10"
        dataKey="id"
      >
        <Column header="Pessoa" style="min-width: 240px">
          <template #body="{ data }">
            <div class="usuario-pessoa">
              <span>{{ data.nomePessoa ?? "-" }}</span>
              <small class="usuario-email">{{ data.email }}</small>
            </div>
          </template>
        </Column>

        <Column header="Perfil" style="width: 150px">
          <template #body="{ data }">
            <Tag :value="rotuloPerfil(data.perfil)" :severity="severityPerfil(data.perfil)" />
          </template>
        </Column>

        <Column header="Acesso" style="width: 250px">
          <template #body="{ data }">
            <div class="usuario-acesso">
              <Tag
                v-if="acessoDoUsuario(data).etiqueta"
                :value="acessoDoUsuario(data).etiqueta!.texto"
                :severity="acessoDoUsuario(data).etiqueta!.severidade"
                data-testid="usuario-acesso-etiqueta"
              />
              <small v-if="acessoDoUsuario(data).aceite" data-testid="usuario-termo-data">
                {{ acessoDoUsuario(data).aceite }}
              </small>
            </div>
          </template>
        </Column>

        <Column header="Ações" style="width: 300px">
          <template #body="{ data }">
            <div class="acoes-usuario">
              <Button
                label="Editar"
                icon="pi pi-pencil"
                severity="secondary"
                outlined
                size="small"
                :disabled="carregando"
                data-testid="usuario-editar"
                @click="abrirEdicao(data)"
              />
              <MenuAcoes
                pequeno
                :itens="itensAcoes(data)"
                :rotulo="`Mais ações de ${data.nomePessoa ?? data.email}`"
                :desabilitado="carregando"
              />
            </div>
          </template>
        </Column>
        <template #empty>
          <div style="padding: 14px; opacity: 0.7">
            Nenhum usuário encontrado para os filtros aplicados.
          </div>
        </template>
      </DataTable>
    </LoadingOverlay>

    <Dialog
      v-model:visible="dialogCriacaoAberto"
      modal
      header="Novo usuário"
      :closable="!salvando"
      :dismissableMask="false"
      class="dialogo-m"
    >
      <div class="page-container">
        <InlineMessage
          :texto="avisoCriacao"
          tipo="erro"
          data-testid="usuario-criacao-erro"
        />
        <LegendaObrigatorio />

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label id="usuario-criacao-pessoa-rotulo" for="usuario-criacao-pessoa">Pessoa *</label>
          <Dropdown
            v-model="formularioCriacao.pessoaId"
            labelId="usuario-criacao-pessoa"
            ariaLabelledby="usuario-criacao-pessoa-rotulo"
            :options="pessoasDisponiveis"
            optionLabel="nome"
            optionValue="id"
            filter
            showClear
            placeholder="Selecione a pessoa"
          />
          <FieldError
            data-testid="usuario-criacao-pessoa-erro"
            :texto="erroDoCampo('PessoaId', 'pessoaId')"
          />
        </div>

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label for="usuario-criacao-email">E-mail de acesso *</label>
          <InputText
            id="usuario-criacao-email"
            v-model="formularioCriacao.email"
            placeholder="email@dominio.com"
            maxlength="100"
            inputmode="email"
          />
          <small
            data-testid="usuario-criacao-email-dica"
            style="font-size: 12px; color: var(--ipb-cinza-claro, #7a7a7a)"
          >
            O e-mail fica também no cadastro da pessoa.
          </small>
          <FieldError
            data-testid="usuario-criacao-email-erro"
            :texto="erroDoCampo('Email', 'email')"
          />
        </div>

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label id="usuario-criacao-perfil-rotulo" for="usuario-criacao-perfil">Perfil *</label>
          <Dropdown
            v-model="formularioCriacao.perfil"
            labelId="usuario-criacao-perfil"
            ariaLabelledby="usuario-criacao-perfil-rotulo"
            :options="opcoesPerfil"
            optionLabel="label"
            optionValue="value"
            placeholder="Selecione o perfil"
          />
          <small class="usuario-dica" data-testid="usuario-criacao-perfil-dica">
            {{ descricaoPerfil(formularioCriacao.perfil) }}
          </small>
          <FieldError :texto="erroDoCampo('Perfil', 'perfil')" />
        </div>

        <!-- R2-NU1: o caminho normal (o link) primeiro, em cinza; a senha manual no fim. -->
        <InlineMessage
          v-if="!formularioCriacao.definirSenhaManual"
          texto="Depois de salvar, aparece um link para você mandar à pessoa pelo WhatsApp. Com ele a pessoa cria a própria senha. O link vale por 7 dias."
          tipo="info"
        />

        <div style="display: flex; align-items: center; gap: 8px">
          <Checkbox
            v-model="formularioCriacao.definirSenhaManual"
            inputId="definirSenhaManual"
            binary
          />
          <label for="definirSenhaManual" style="cursor: pointer">
            Definir a senha agora, sem link
          </label>
        </div>

        <div
          v-if="formularioCriacao.definirSenhaManual"
          style="display: flex; flex-direction: column; gap: 6px"
        >
          <label for="usuario-criacao-senha">Senha inicial *</label>
          <Password
            v-model="formularioCriacao.senha"
            inputId="usuario-criacao-senha"
            toggleMask
            :feedback="false"
            placeholder="Mínimo de 6 caracteres"
            :inputStyle="{ width: '100%' }"
            style="width: 100%"
          />
          <FieldError
            data-testid="usuario-criacao-senha-erro"
            :texto="erroDoCampo('Senha', 'senha')"
          />
        </div>

        <InlineMessage
          v-if="pessoasDisponiveis.length === 0"
          texto="Todas as pessoas cadastradas já possuem usuário vinculado."
          tipo="aviso"
        />
      </div>

      <template #footer>
        <Button
          label="Cancelar"
          severity="secondary"
          :disabled="salvando"
          data-testid="usuario-criacao-cancelar"
          @click="dialogCriacaoAberto = false"
        />
        <Button
          :label="formularioCriacao.definirSenhaManual ? 'Salvar' : 'Salvar e gerar link'"
          icon="pi pi-check"
          :loading="salvando"
          data-testid="usuario-criacao-salvar"
          @click="salvarNovo"
        />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="dialogEdicaoAberto"
      modal
      header="Editar usuário"
      :closable="!salvando"
      :dismissableMask="false"
      class="dialogo-p"
    >
      <div class="page-container">
        <InlineMessage
          :texto="avisoEdicao"
          tipo="erro"
          data-testid="usuario-edicao-erro"
        />

        <LegendaObrigatorio />

        <!-- R2-EU1: a pessoa como texto (o campo desabilitado parecia editável). -->
        <p class="usuario-edicao-pessoa" data-testid="usuario-edicao-pessoa">
          <strong>Pessoa:</strong> {{ editandoUsuario?.nomePessoa ?? "-" }}
        </p>

        <div style="display: flex; flex-direction: column; gap: 6px">
          <label for="usuario-edicao-email">E-mail de acesso *</label>
          <InputText
            id="usuario-edicao-email"
            v-model="formularioEdicao.email"
            maxlength="100"
            data-testid="usuario-edicao-email"
          />
          <small
            data-testid="usuario-edicao-email-dica"
            style="font-size: 12px; color: var(--ipb-cinza-claro, #7a7a7a)"
          >
            Se mudar o e-mail, a pessoa passa a entrar com o e-mail novo. Um link de acesso
            ainda não usado deixa de valer.
          </small>
          <FieldError
            data-testid="usuario-edicao-email-erro"
            :texto="erroDoCampo('Email', 'email')"
          />
        </div>

        <div class="usuario-edicao-linha">
          <div style="display: flex; flex-direction: column; gap: 6px">
            <label id="usuario-edicao-perfil-rotulo" for="usuario-edicao-perfil">Perfil *</label>
            <Dropdown
              v-model="formularioEdicao.perfil"
              labelId="usuario-edicao-perfil"
              ariaLabelledby="usuario-edicao-perfil-rotulo"
              :options="opcoesPerfil"
              optionLabel="label"
              optionValue="value"
              data-testid="usuario-perfil"
            />
            <FieldError :texto="erroDoCampo('Perfil', 'perfil')" />
          </div>

          <div style="display: flex; flex-direction: column; gap: 6px">
            <label id="usuario-edicao-status-rotulo" for="usuario-edicao-status">Situação</label>
            <Dropdown
              v-model="formularioEdicao.ativo"
              labelId="usuario-edicao-status"
              ariaLabelledby="usuario-edicao-status-rotulo"
              :options="[
                { label: 'Ativo', value: true },
                { label: 'Inativo', value: false },
              ]"
              optionLabel="label"
              optionValue="value"
              data-testid="usuario-status"
            />
            <FieldError
              data-testid="usuario-edicao-status-erro"
              :texto="erroDoCampo('Ativo', 'ativo')"
            />
          </div>
        </div>

        <InlineMessage
          v-if="
            editandoUsuario &&
            editandoUsuario.id === autenticacao.usuarioId &&
            !formularioEdicao.ativo &&
            !erroDoCampo('Ativo', 'ativo')
          "
          texto="Você não pode inativar a sua própria conta."
          tipo="aviso"
        />
      </div>

      <template #footer>
        <Button
          label="Cancelar"
          severity="secondary"
          :disabled="salvando"
          data-testid="usuario-edicao-cancelar"
          @click="dialogEdicaoAberto = false"
        />
        <Button
          label="Salvar"
          icon="pi pi-check"
          :loading="salvando"
          data-testid="usuario-salvar"
          @click="salvarEdicao"
        />
      </template>
    </Dialog>

    <!-- R2-CV1, R2-CV2: título com o nome, texto do que a pessoa vai fazer, WhatsApp como
         único botão principal, "Copiar link" com texto e "Fechar" secundário. -->
    <Dialog
      v-model:visible="dialogConviteAberto"
      modal
      :header="`Link de acesso de ${conviteAtual?.nomePessoa ?? conviteAtual?.email ?? ''}`"
      :dismissableMask="false"
      class="dialogo-m"
    >
      <div class="page-container" v-if="conviteAtual">
        <!-- Corretiva G5: e-mail longo quebra dentro do diálogo a 360 px. -->
        <p style="margin: 0; overflow-wrap: anywhere" data-testid="convite-texto">
          Mande este link para
          <strong>{{ conviteAtual.nomePessoa ?? conviteAtual.email }}</strong>. Ao abrir, a pessoa
          cria a própria senha e aceita o Termo de Uso. Depois ela entra com o e-mail
          <strong>{{ conviteAtual.email }}</strong>.
        </p>
        <p
          v-if="conviteAtual.redefinicao"
          style="margin: 0"
          data-testid="convite-senha-antiga"
        >
          A senha antiga continua valendo até a pessoa criar a nova. Só a própria pessoa define a
          senha.
        </p>

        <Button
          label="Enviar pelo WhatsApp"
          icon="pi pi-whatsapp"
          style="width: 100%"
          data-testid="convite-whatsapp"
          @click="abrirWhatsAppConvite"
        />

        <div class="convite-link">
          <InputText
            :modelValue="conviteAtual.link"
            readonly
            aria-label="Link de acesso"
            style="flex: 1; min-width: 0"
            @focus="($event.target as HTMLInputElement).select()"
          />
          <Button
            label="Copiar link"
            icon="pi pi-copy"
            severity="secondary"
            outlined
            data-testid="convite-copiar"
            @click="copiarLinkConvite"
          />
        </div>

        <InlineMessage
          :texto="`O link${
            conviteAtual.expiraEm
              ? ` vale até ${formatarDataConvite(conviteAtual.expiraEm)} e`
              : ''
          } funciona uma vez só. Ele não aparece de novo. Se a pessoa perder o link, gere outro em Usuários.`"
          tipo="info"
        />
      </div>

      <template #footer>
        <Button
          label="Fechar"
          severity="secondary"
          data-testid="convite-fechar"
          @click="dialogConviteAberto = false"
        />
      </template>
    </Dialog>
  </div>
</template>

<style scoped>
.usuario-pessoa,
.usuario-acesso {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
}

.usuario-email {
  color: var(--ipb-cinza, #4d4d4d);
  overflow-wrap: anywhere;
}

.usuario-dica {
  font-size: 12.5px;
  color: var(--ipb-cinza, #4d4d4d);
}

.usuario-edicao-pessoa {
  margin: 0;
}

/* US4: o Perfil encolhe junto com o diálogo (a 360 px ficava com 88 px). */
.usuario-edicao-linha {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 180px);
  gap: 12px;
}

.usuario-edicao-linha > * {
  min-width: 0;
}

.acoes-usuario {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: nowrap;
}

/* Os botões da linha não encolhem: com a ação única como botão direto (ajuste de
   14/12/2026), o "Editar" chegava a virar "Edi". */
.acoes-usuario > * {
  flex-shrink: 0;
}

.convite-link {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}

/* Entrega G: filtros (Buscar · Perfil · Situação). As colunas fixas estouravam os 360 px
   e alargavam a página; abaixo de 576 px os campos empilham numa coluna. */
.usuarios-filtros {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) 220px 180px;
  gap: 10px;
  align-items: end;
}

.usuarios-filtros > * {
  min-width: 0;
}

@media (max-width: 575.98px) {
  .usuarios-filtros {
    grid-template-columns: minmax(0, 1fr);
  }

  .usuarios-filtros :deep(.p-inputtext),
  .usuarios-filtros :deep(.p-select) {
    width: 100%;
  }

  .usuario-edicao-linha {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
