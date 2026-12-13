import { diaDoInstante } from "./dataEntrada";
import type { HistoricoPresencaPessoaVM } from "../modelos/dtos";
import type { MinhaFrequenciaTurmaVM } from "../servicos/meusDadosServico";

// RF3 / CSU04 (Grupo 6c): regras do Painel do aluno. Tudo sai da Minha frequência de cada
// turma (RF6: últimos 90 dias, só aulas com a chamada fechada e com registro do aluno), para
// os números serem os mesmos da tela Minha frequência. O histórico da pessoa (RF34) entra só
// para a observação das aulas perdidas. Sem comparação com outros alunos e sem a
// classificação do Acompanhamento (RNF 3.7).

// Quantas aulas aparecem na trilha "Últimas aulas" (cerca de 90 dias de domingos).
export const AULAS_NA_TRILHA = 13;

// Sequência positiva: aparece a partir de duas presenças seguidas.
export const SEQUENCIA_MINIMA = 2;

export type AulaDaTrilha = { aulaId: number; data: string; presente: boolean };

export type UltimaAulaDoAluno =
  | {
      tipo: "fechada";
      data: string;
      presente: boolean;
      tema: string | null;
      // Aulas da turma com registro do aluno no mesmo dia (duas aulas no domingo, por exemplo).
      aulasNoDia: number;
      presentesNoDia: number;
    }
  | { tipo: "pendente"; data: string };

export type AulaPerdida = {
  aulaId: number;
  data: string;
  departamentoId: number;
  turma: string;
  tema: string | null;
  observacao: string | null;
  // Aulas da turma com registro do aluno no mesmo dia: com mais de uma, a data sozinha não
  // diz qual aula foi perdida.
  aulasNoDia: number;
};

function instante(data: string) {
  const t = new Date(data).getTime();
  return Number.isNaN(t) ? 0 : t;
}

// Ordem única das aulas, da mais antiga para a mais recente: pela data e, na mesma data (duas
// aulas no mesmo dia), pelo id da aula. A última aula, a trilha, a sequência e as aulas
// perdidas usam esta ordem, para nunca discordarem entre si.
export function compararAulas(a: { data: string; id: number }, b: { data: string; id: number }) {
  return instante(a.data) - instante(b.data) || a.id - b.id;
}

// Aulas com registro Presente ou Ausente, da mais antiga para a mais recente.
function aulasRegistradas(f: MinhaFrequenciaTurmaVM): AulaDaTrilha[] {
  return f.aulas
    .filter((a) => a.situacao === "Presente" || a.situacao === "Ausente")
    .map((a) => ({ aulaId: a.aulaId, data: a.data, presente: a.situacao === "Presente" }))
    .sort((a, b) => compararAulas({ data: a.data, id: a.aulaId }, { data: b.data, id: b.aulaId }));
}

// Aulas registradas por dia local (o mesmo dia que a tela mostra).
function aulasPorDia(aulas: AulaDaTrilha[]) {
  const porDia = new Map<string, AulaDaTrilha[]>();
  for (const a of aulas) {
    const dia = diaDoInstante(a.data);
    porDia.set(dia, [...(porDia.get(dia) ?? []), a]);
  }
  return porDia;
}

// Aulas com a chamada fechada e registro do aluno: a base do percentual do RF6.
export function registrosDaTurma(f: MinhaFrequenciaTurmaVM) {
  return f.presentes + f.ausentesMarcados;
}

// Percentual do RF6, ou null quando o aluno ainda não tem aula com a chamada fechada.
export function frequenciaDaTurma(f: MinhaFrequenciaTurmaVM): number | null {
  return registrosDaTurma(f) > 0 ? f.percentualPresenca : null;
}

// Mesmo formato no Painel e na Minha frequência: até duas casas, vírgula, e o traço sem aula.
export function formatarFrequencia(valor: number | null) {
  return valor === null ? "—" : `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}

export function trilhaDaTurma(f: MinhaFrequenciaTurmaVM, limite = AULAS_NA_TRILHA): AulaDaTrilha[] {
  return aulasRegistradas(f).slice(-limite);
}

// Presenças seguidas a partir da aula mais recente. Faltas não são contadas (RNF 3.7).
export function sequenciaDePresencas(f: MinhaFrequenciaTurmaVM) {
  const aulas = aulasRegistradas(f);
  let seguidas = 0;
  for (let i = aulas.length - 1; i >= 0 && aulas[i]!.presente; i--) seguidas++;
  return seguidas;
}

// A aula mais recente da turma para o aluno: a última com a chamada fechada ou, se houver
// uma aula mais nova com a data já passada e a chamada ainda aberta, essa aula.
export function ultimaAulaDaTurma(f: MinhaFrequenciaTurmaVM): UltimaAulaDoAluno | null {
  const fechadas = aulasRegistradas(f);
  const fechada = fechadas[fechadas.length - 1];
  const pendentes = [...f.aulasPendentes].sort(compararAulas);
  const pendente = pendentes[pendentes.length - 1];

  if (pendente && (!fechada || compararAulas(pendente, { data: fechada.data, id: fechada.aulaId }) > 0)) {
    return { tipo: "pendente", data: pendente.data };
  }
  if (fechada) {
    const tema = f.aulas.find((a) => a.aulaId === fechada.aulaId)?.tema?.trim() || null;
    const doDia = aulasPorDia(fechadas).get(diaDoInstante(fechada.data)) ?? [fechada];
    return {
      tipo: "fechada",
      data: fechada.data,
      presente: fechada.presente,
      tema,
      aulasNoDia: doDia.length,
      presentesNoDia: doDia.filter((a) => a.presente).length,
    };
  }
  return null;
}

// Aulas em que o aluno esteve ausente, da mais recente para a mais antiga, com o tema e a
// observação da chamada (do histórico da pessoa).
export function aulasPerdidas(
  turmas: MinhaFrequenciaTurmaVM[],
  historico: HistoricoPresencaPessoaVM[],
): AulaPerdida[] {
  const observacoes = new Map(historico.map((h) => [h.aulaId, h.observacao?.trim() || null]));
  return turmas
    .flatMap((f) => {
      const porDia = aulasPorDia(aulasRegistradas(f));
      return f.aulas
        .filter((a) => a.situacao === "Ausente")
        .map((a) => ({
          aulaId: a.aulaId,
          data: a.data,
          departamentoId: f.departamentoId,
          turma: f.nomeDepartamento,
          tema: a.tema?.trim() || null,
          observacao: observacoes.get(a.aulaId) ?? null,
          aulasNoDia: porDia.get(diaDoInstante(a.data))?.length ?? 1,
        }));
    })
    .sort((a, b) => compararAulas({ data: b.data, id: b.aulaId }, { data: a.data, id: a.aulaId }));
}

// "Professor(a): Ana" ou, com mais de um responsável, "Professores: Ana e Bruno". A API manda
// os nomes separados por vírgula.
export function textoProfessores(responsavel: string | null) {
  const nomes = (responsavel ?? "")
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);
  if (nomes.length === 0) return null;
  if (nomes.length === 1) return `Professor(a): ${nomes[0]}`;
  return `Professores: ${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}
