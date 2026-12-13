import {
  aulasPerdidas,
  formatarFrequencia,
  frequenciaDaTurma,
  sequenciaDePresencas,
  textoProfessores,
  trilhaDaTurma,
  ultimaAulaDaTurma,
} from "./painelAluno";
import type { HistoricoPresencaPessoaVM } from "../modelos/dtos";
import type { MinhaFrequenciaTurmaVM } from "../servicos/meusDadosServico";

// Grupo 6c: regras do Painel do aluno, sobre a resposta da Minha frequência (RF6).
function frequencia(
  aulas: Array<[number, string, "Presente" | "Ausente", (string | null)?]>,
  pendentes: string[] = [],
): MinhaFrequenciaTurmaVM {
  const presentes = aulas.filter((a) => a[2] === "Presente").length;
  const ausentes = aulas.length - presentes;
  return {
    departamentoId: 7,
    nomeDepartamento: "Jovens",
    dataInicio: "2026-09-14T04:00:00Z",
    dataFim: "2026-12-14T03:59:59Z",
    totalAulas: aulas.length,
    presentes,
    ausentesMarcados: ausentes,
    naoRegistrado: 0,
    percentualPresenca: aulas.length ? Math.round((presentes / aulas.length) * 10000) / 100 : 0,
    // A API manda da mais recente para a mais antiga.
    aulas: aulas
      .map(([aulaId, data, situacao, tema]) => ({ aulaId, data: `${data}T12:00:00Z`, situacao, tema: tema ?? null }))
      .sort((a, b) => b.data.localeCompare(a.data)),
    aulasPendentes: pendentes.map((data, i) => ({
      id: 900 + i,
      data: `${data}T12:00:00Z`,
      materia: "Gênesis",
      professor: "Prof. Exemplo",
      departamentoId: 7,
      departamento: "Jovens",
    })),
  };
}

describe("painelAluno — frequência e trilha", () => {
  it("frequência do RF6, ou nula sem aula com a chamada fechada", () => {
    expect(frequenciaDaTurma(frequencia([[1, "2026-11-01", "Presente"], [2, "2026-11-08", "Ausente"]]))).toBe(50);
    expect(frequenciaDaTurma(frequencia([]))).toBeNull();
  });

  it("formato com vírgula e até duas casas, e o traço sem aula", () => {
    expect(formatarFrequencia(84.62)).toBe("84,62%");
    expect(formatarFrequencia(100)).toBe("100%");
    expect(formatarFrequencia(0)).toBe("0%");
    expect(formatarFrequencia(null)).toBe("—");
  });

  it("trilha da mais antiga para a mais recente, com as últimas aulas até o limite", () => {
    const f = frequencia([
      [1, "2026-11-01", "Presente"],
      [3, "2026-11-15", "Ausente"],
      [2, "2026-11-08", "Presente"],
    ]);
    expect(trilhaDaTurma(f).map((a) => a.aulaId)).toEqual([1, 2, 3]);
    expect(trilhaDaTurma(f, 2).map((a) => [a.aulaId, a.presente])).toEqual([[2, true], [3, false]]);
  });

  it("sequência conta só as presenças seguidas a partir da aula mais recente", () => {
    expect(
      sequenciaDePresencas(
        frequencia([
          [1, "2026-11-01", "Presente"],
          [2, "2026-11-08", "Ausente"],
          [3, "2026-11-15", "Presente"],
          [4, "2026-11-22", "Presente"],
        ]),
      ),
    ).toBe(2);
    expect(sequenciaDePresencas(frequencia([[1, "2026-11-01", "Presente"], [2, "2026-11-08", "Ausente"]]))).toBe(0);
    expect(sequenciaDePresencas(frequencia([]))).toBe(0);
  });
});

describe("painelAluno — última aula", () => {
  it("a última com a chamada fechada, com a presença e o tema", () => {
    const f = frequencia([
      [1, "2026-11-29", "Presente", "Noé"],
      [2, "2026-12-06", "Ausente", "A criação"],
    ]);
    expect(ultimaAulaDaTurma(f)).toEqual({
      tipo: "fechada",
      data: "2026-12-06T12:00:00Z",
      presente: false,
      tema: "A criação",
      aulasNoDia: 1,
      presentesNoDia: 0,
    });
  });

  it("uma aula mais nova com a chamada ainda aberta vem no lugar, sem professor", () => {
    const f = frequencia([[1, "2026-12-06", "Presente"]], ["2026-11-29", "2026-12-13"]);
    expect(ultimaAulaDaTurma(f)).toEqual({ tipo: "pendente", data: "2026-12-13T12:00:00Z" });
  });

  it("pendente mais antiga que a última fechada não muda nada", () => {
    const f = frequencia([[1, "2026-12-06", "Presente"]], ["2026-11-29"]);
    expect(ultimaAulaDaTurma(f)?.tipo).toBe("fechada");
  });

  it("só a pendente, ou nenhuma aula", () => {
    expect(ultimaAulaDaTurma(frequencia([], ["2026-12-13"]))?.tipo).toBe("pendente");
    expect(ultimaAulaDaTurma(frequencia([]))).toBeNull();
  });
});

describe("painelAluno — aulas perdidas", () => {
  it("só as ausências, da mais recente para a mais antiga, com tema e observação do histórico", () => {
    const jovens = frequencia([
      [1, "2026-11-01", "Ausente", "Noé e a aliança"],
      [2, "2026-11-08", "Presente", "Babel"],
      [3, "2026-11-15", "Ausente", "  "],
    ]);
    const adultos = { ...frequencia([[10, "2026-11-10", "Ausente", "Rute"]]), departamentoId: 8, nomeDepartamento: "Adultos" };
    const historico = [
      { aulaId: 1, observacao: "viagem com a família" },
      { aulaId: 3, observacao: "   " },
    ] as HistoricoPresencaPessoaVM[];

    const lista = aulasPerdidas([jovens, adultos], historico);
    expect(lista.map((a) => [a.aulaId, a.turma, a.tema, a.observacao])).toEqual([
      [3, "Jovens", null, null],
      [10, "Adultos", "Rute", null],
      [1, "Jovens", "Noé e a aliança", "viagem com a família"],
    ]);
  });
});

// Ajuste dos testes manuais da 6c: com duas aulas da turma na mesma data, a última aula, a
// trilha e a sequência discordavam. A ordem é uma só: data e, na mesma data, o id da aula.
describe("painelAluno — duas aulas na mesma data", () => {
  // 09/12 tem duas aulas: a 20 (ausente) e a 21 (presente), no mesmo instante.
  const base = frequencia([
    [19, "2026-12-06", "Presente"],
    [20, "2026-12-09", "Ausente", "Primeira do dia"],
    [21, "2026-12-09", "Presente", "Segunda do dia"],
  ]);
  const emQualquerOrdem = [base, { ...base, aulas: [...base.aulas].reverse() }];

  it("a última aula é a de maior id, em qualquer ordem da resposta, com as aulas do dia contadas", () => {
    for (const f of emQualquerOrdem) {
      expect(ultimaAulaDaTurma(f)).toEqual({
        tipo: "fechada",
        data: "2026-12-09T12:00:00Z",
        presente: true,
        tema: "Segunda do dia",
        aulasNoDia: 2,
        presentesNoDia: 1,
      });
    }
  });

  it("trilha e sequência na mesma ordem da última aula", () => {
    for (const f of emQualquerOrdem) {
      const trilha = trilhaDaTurma(f);
      expect(trilha.map((a) => a.aulaId)).toEqual([19, 20, 21]);
      expect(trilha[trilha.length - 1]!.presente).toBe((ultimaAulaDaTurma(f) as { presente: boolean }).presente);
      expect(sequenciaDePresencas(f)).toBe(1);
    }
  });

  it("aulas perdidas no mesmo dia vêm da de maior id para a de menor", () => {
    const duasFaltas = frequencia([
      [30, "2026-12-09", "Ausente"],
      [31, "2026-12-09", "Ausente"],
    ]);
    for (const f of [duasFaltas, { ...duasFaltas, aulas: [...duasFaltas.aulas].reverse() }]) {
      expect(aulasPerdidas([f], []).map((a) => [a.aulaId, a.aulasNoDia])).toEqual([[31, 2], [30, 2]]);
    }
  });

  it("pendente na mesma data da última fechada: vale o id da aula", () => {
    const fechada = frequencia([[21, "2026-12-09", "Presente"]]);
    const pendenteDepois = { ...fechada, aulasPendentes: frequencia([], ["2026-12-09"]).aulasPendentes };
    // A pendente do helper tem id 900, maior que 21: é a mais recente.
    expect(ultimaAulaDaTurma(pendenteDepois)?.tipo).toBe("pendente");
    const pendenteAntes = {
      ...fechada,
      aulasPendentes: pendenteDepois.aulasPendentes.map((a) => ({ ...a, id: 5 })),
    };
    expect(ultimaAulaDaTurma(pendenteAntes)?.tipo).toBe("fechada");
  });
});

describe("painelAluno — professores", () => {
  it("um nome, vários nomes ou nenhum", () => {
    expect(textoProfessores("Ana Luiza Costa")).toBe("Professor(a): Ana Luiza Costa");
    expect(textoProfessores("Paula Regina Lima, Daniel")).toBe("Professores: Paula Regina Lima e Daniel");
    expect(textoProfessores("Ana, Bruno, Carla")).toBe("Professores: Ana, Bruno e Carla");
    expect(textoProfessores(" , ")).toBeNull();
    expect(textoProfessores(null)).toBeNull();
  });
});
