import type { AceiteTermoVM, TermoIgrejaVM } from "../modelos/dtos";
import { rotuloMeioAceite } from "../servicos/termoServico";

export const TERMO_PENDENTE = "Pendente";
export const DICA_TERMO_PENDENTE =
  "A pessoa ainda não aceitou o Termo de Uso e Sigilo.";

export type ResumoTermoUsuario = {
  // Texto da tag: "Pendente", "Aceito v1.0" ou "Versão anterior (v1.0)".
  rotulo: string;
  severidade: "success" | "warn";
  // Data e hora do aceite formatadas (dd/mm/aaaa hh:mm); vazio sem aceite.
  quando: string;
  dica: string;
};

function formatarQuando(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "";
  return data.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * RF43 / RNF 43.1: na lista de Usuários, cada conta mostra se possui aceite do
 * Termo de Uso e Sigilo, com a versão e a data e hora do aceite. `aceite` null é
 * conta sem aceite registrado; `vigente` false é aceite de uma versão anterior.
 */
export function resumirTermoUsuario(
  aceite: AceiteTermoVM | null | undefined,
): ResumoTermoUsuario {
  if (!aceite) {
    return {
      rotulo: TERMO_PENDENTE,
      severidade: "warn",
      quando: "",
      dica: DICA_TERMO_PENDENTE,
    };
  }

  const quando = formatarQuando(aceite.aceitoEm);
  if (aceite.vigente) {
    return {
      rotulo: `Aceito v${aceite.versao}`,
      severidade: "success",
      quando,
      dica: `Aceito em ${quando}.`,
    };
  }
  return {
    rotulo: `Versão anterior (v${aceite.versao})`,
    severidade: "warn",
    quando,
    dica: `Aceitou a versão ${aceite.versao} em ${quando}, mas a versão vigente ainda está pendente.`,
  };
}

/**
 * Testes manuais das telas 4 e 5 (16/12/2026): a API não guarda se a conta já teve senha (a
 * conta criada por convite nasce com uma senha aleatória, que ninguém conhece). O sinal que a
 * tela tem é o aceite do Termo: o primeiro acesso só consome o convite com o aceite (RNF 40.5),
 * e quem entra com senha aceita o Termo antes de usar o sistema. Sem convite pendente, a conta
 * tem senha. Com convite pendente, só se já houver aceite (o link é de redefinição).
 * Limite conhecido: a conta criada com senha pelo Admin que nunca entrou e ganhou um link
 * aparece como "Ainda não criou a senha".
 */
export function contaJaTemSenha(usuario: { convitePendente: boolean; aceiteTermo?: AceiteTermoVM | null }): boolean {
  return !usuario.convitePendente || Boolean(usuario.aceiteTermo);
}

export type AcessoUsuario = {
  // No máximo uma etiqueta, pela prioridade: Inativo, Ainda não criou a senha (ou Link de
  // acesso pendente, quando a conta já tem senha), Termo pendente (ou de versão anterior).
  // Sem pendência, nenhuma.
  etiqueta: { texto: string; severidade: "secondary" | "warn" } | null;
  // RNF 43.1: a versão e a data e hora do aceite continuam visíveis sempre que houver aceite.
  aceite: string;
};

/**
 * Revisão de usabilidade (13/12/2026), coluna "Acesso" de Usuários: antes a linha de uma
 * conta com convite mostrava "Ativo", "Convite pendente" e "Pendente" (dois "pendentes" com
 * sentidos diferentes). Agora uma etiqueta só e a linha do aceite.
 */
export function resumirAcessoUsuario(usuario: {
  ativo: boolean;
  convitePendente: boolean;
  aceiteTermo?: AceiteTermoVM | null;
}): AcessoUsuario {
  const aceite = usuario.aceiteTermo;
  const quando = aceite ? formatarQuando(aceite.aceitoEm) : "";
  const textoAceite = aceite ? `Termo v${aceite.versao} aceito em ${quando}` : "";

  let etiqueta: AcessoUsuario["etiqueta"] = null;
  if (!usuario.ativo) etiqueta = { texto: "Inativo", severidade: "secondary" };
  else if (usuario.convitePendente)
    etiqueta = contaJaTemSenha(usuario)
      ? { texto: "Link de acesso pendente", severidade: "warn" }
      : { texto: "Ainda não criou a senha", severidade: "warn" };
  else if (!aceite) etiqueta = { texto: "Termo pendente", severidade: "warn" };
  else if (!aceite.vigente) etiqueta = { texto: "Termo de versão anterior", severidade: "warn" };

  return { etiqueta, aceite: textoAceite };
}

/**
 * RF43: o aceite da própria conta, como Meus Dados e a consulta do Termo mostram:
 * "Versão X, aceito em DD/MM/AAAA HH:MM (meio)". Null sem aceite.
 */
export function resumirMeuAceite(aceite: AceiteTermoVM | null | undefined) {
  if (!aceite) return null;
  const meio = rotuloMeioAceite(aceite.meio);
  const sufixoMeio = meio ? ` (${meio})` : "";
  return {
    versao: aceite.versao,
    vigente: aceite.vigente,
    texto: `Versão ${aceite.versao}, aceito em ${formatarQuando(aceite.aceitoEm)}${sufixoMeio}`,
  };
}

/**
 * RNF 42.7: canal da igreja para dúvidas sobre dados pessoais, e-mail e/ou telefone
 * cadastrados. Vazio quando a igreja ainda não informou nenhum: quem mostra deixa isso
 * explícito, nunca inventa um contato.
 */
export function contatoDaIgreja(igreja: TermoIgrejaVM | null | undefined): string {
  return [igreja?.email?.trim(), igreja?.telefone?.trim()]
    .filter((p): p is string => Boolean(p))
    .join(" · ");
}
