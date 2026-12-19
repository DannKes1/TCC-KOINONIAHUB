import { expect } from "@playwright/test";
import type { APIRequestContext } from "@playwright/test";

import {
  consolidarAula,
  criarAtribuicao,
  criarAula,
  criarDepartamento,
  criarMateria,
  criarPessoa,
  criarUsuario,
  matricular,
  obterChamada,
  registrarChamada,
} from "./api";
import { emailE2E } from "./semente";

// Dados que enchem as tabelas para conferir a largura (E2E-M3): nomes longos, matrícula,
// atribuição, matéria, pessoa e conta inativas, e uma turma de Relatórios com duas aulas
// Consolidadas e alunos em situação crítica, com motivos, faltas seguidas e Resumo do dia.
// `api` já está logado como Admin.
export type DadosLargos = { turmaLarga: { id: number }; turmaRelatorios: { id: number }; dataUltimaAula: string };

function diasAtras(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

function diaCivil(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function criarDadosLargos(
  api: APIRequestContext,
  semente: { id: string; professor: { pessoaId: number }; aluno: { pessoaId: number }; admin: { nome: string } },
): Promise<DadosLargos> {
  const { id, professor, aluno, admin } = semente;
  const nomeLongo = (quem: string) => `${quem} Aparecida dos Santos Albuquerque Ferreira ${id}`;
  let turmaLarga: { id: number };
  turmaLarga = await criarDepartamento(api, `Turma das larguras com nome comprido ${id}`);

  const ativa = await criarPessoa(api, nomeLongo("Maria"));
  const inativada = await criarPessoa(api, nomeLongo("Joana"));
  for (const pessoa of [ativa, inativada]) {
    const r = await api.post(`/api/departamentos/${turmaLarga.id}/matriculas`, { data: { PessoaId: pessoa.id } });
    expect(r.ok(), `matrícula de ${pessoa.nome}`).toBe(true);
    if (pessoa === inativada) {
      const { id: matriculaId } = (await r.json()) as { id: number };
      const saida = await api.delete(`/api/departamentos/${turmaLarga.id}/matriculas/${matriculaId}`);
      expect(saida.ok(), "inativar a matrícula").toBe(true);
    }
  }

  const auxiliarAntiga = await criarPessoa(api, nomeLongo("Lúcia"));
  for (const [pessoaId, funcao, encerrar] of [
    [professor.pessoaId, "Professor", false],
    [auxiliarAntiga.id, "Auxiliar", true],
  ] as const) {
    const r = await api.post("/api/atribuicoes", {
      data: { PessoaId: pessoaId, DepartamentoId: turmaLarga.id, Funcao: funcao, Ativo: true },
    });
    expect(r.ok(), `atribuição ${funcao}`).toBe(true);
    if (encerrar) {
      const { id: atribuicaoId } = (await r.json()) as { id: number };
      const fim = await api.patch(`/api/atribuicoes/${atribuicaoId}/encerrar`);
      expect(fim.ok(), "encerrar a atribuição").toBe(true);
    }
  }

  await criarMateria(api, turmaLarga.id, `Matéria ativa de nome comprido ${id}`);
  const materiaInativa = await criarMateria(api, turmaLarga.id, `Matéria inativa de nome comprido ${id}`);
  const inativarMateria = await api.put(`/api/materias/${materiaInativa.id}`, {
    data: { Nome: `Matéria inativa de nome comprido ${id}`, DepartamentoId: turmaLarga.id, OrdemExibicao: 2, Ativo: false },
  });
  expect(inativarMateria.ok(), "inativar a matéria").toBe(true);

  const pessoaInativa = await criarPessoa(api, nomeLongo("Rosa"));
  const inativarPessoa = await api.put(`/api/pessoas/${pessoaInativa.id}`, {
    data: { Nome: pessoaInativa.nome, Situacao: "Inativo" },
  });
  expect(inativarPessoa.ok(), "inativar a pessoa").toBe(true);

  const pessoaConta = await criarPessoa(api, nomeLongo("Clara"));
  const conta = await criarUsuario(api, { pessoaId: pessoaConta.id, email: emailE2E("larguras.m3", id), perfil: "Professor" });
  const inativarConta = await api.patch(`/api/usuarios/${conta.id}`, { data: { Ativo: false } });
  expect(inativarConta.ok(), "inativar a conta").toBe(true);

  // Turma de Relatórios: quatro alunos de nome longo e o aluno da semente, duas aulas
  // Consolidadas. B falta nas duas (crítico, duas faltas seguidas), C falta na última e D na
  // primeira (50%, crítico), o aluno da semente falta na última (a Minha frequência dele tem
  // linhas). O Admin entra como Auxiliar (Minhas Turmas dele tem linha) e uma aula Em aberto de
  // dois dias atrás fica pendente de fechamento (Painel do Professor).
  const turmaRelatorios = await criarDepartamento(api, `Turma dos relatórios com nome comprido ${id}`);
  await criarAtribuicao(api, professor.pessoaId, turmaRelatorios.id, "Professor");
  const materia = await criarMateria(api, turmaRelatorios.id, `Matéria dos relatórios de nome comprido ${id}`);
  const alunos: { id: number; nome: string }[] = [];
  for (const quem of ["Ana", "Bruno", "Carla", "Davi"]) {
    const pessoa = await criarPessoa(api, nomeLongo(quem));
    await matricular(api, turmaRelatorios.id, pessoa.id, diaCivil(diasAtras(20)));
    alunos.push(pessoa);
  }
  await matricular(api, turmaRelatorios.id, aluno.pessoaId, diaCivil(diasAtras(20)));
  alunos.push({ id: aluno.pessoaId, nome: "aluno da semente" });
  const pessoas = (await (await api.get("/api/pessoas")).json()) as { id: number; nome: string }[];
  const pessoaAdmin = pessoas.find((p) => p.nome === admin.nome);
  expect(pessoaAdmin, "pessoa do Admin").toBeTruthy();
  await criarAtribuicao(api, pessoaAdmin!.id, turmaRelatorios.id, "Auxiliar");
  const presencas = [
    [true, false, true, false, true],
    [true, false, false, true, false],
  ];
  let ultima = diasAtras(5);
  for (const [i, dias] of [10, 5].entries()) {
    const data = diasAtras(dias);
    data.setHours(12, 0, 0, 0);
    ultima = data;
    const aula = await criarAula(api, {
      materiaId: materia.id,
      professorId: professor.pessoaId,
      data,
      tema: `Tema de aula comprido para a largura ${i + 1}`,
    });
    const chamada = await obterChamada(api, aula.id);
    await registrarChamada(
      api,
      aula.id,
      chamada.map((linha) => ({
        alunoDepartamentoId: linha.alunoDepartamentoId,
        presente: presencas[i]![alunos.findIndex((a) => a.id === linha.pessoaId)]!,
      })),
    );
    await consolidarAula(api, aula.id);
  }

  const pendente = diasAtras(2);
  pendente.setHours(12, 0, 0, 0);
  await criarAula(api, { materiaId: materia.id, professorId: professor.pessoaId, data: pendente, tema: "Aula ainda aberta" });

  return { turmaLarga: turmaLarga!, turmaRelatorios, dataUltimaAula: diaCivil(ultima) };
}
