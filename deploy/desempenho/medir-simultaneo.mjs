#!/usr/bin/env node
// Cenário simultâneo de desempenho (RNFs "até 3 segundos em condições normais de uso"): S sessões
// ao mesmo tempo abrem a chamada, salvam a chamada e leem três relatórios. Rodadas padrão com 10
// e 30 sessões. Sai, por operação, a mediana, o p95, o máximo (em segundos) e os erros.
//
// ESTE SCRIPT GRAVA DADOS no sistema em que roda. O que ele grava e como remover está no
// README.md desta pasta. Resumo: uma turma própria "Teste de carga ...",
// com uma matéria, um professor e alunos criados para ela, matrículas, uma aula Em aberto por
// sessão e as presenças dessas aulas. Nenhuma turma real recebe gravação: os relatórios lidos
// são os da turma real (KH_TURMA), só leitura. A API não apaga presença nem aula com presença,
// então a remoção completa é por SQL: o script grava o arquivo carga-limpeza-<marca>.sql com os
// ids exatos, atualizado a cada passo (vale também se a execução parar no meio).
//
// Uso (Node 18 ou mais novo, sem dependência):
//   KH_EMAIL='conta.admin@teste' node medir-simultaneo.mjs
//   (a senha é pedida sem eco; KH_SENHA no ambiente também é aceita)
//
// Opções por variável de ambiente:
//   KH_BASE        endereço do sistema                 (padrão: https://koinoniahub.tech)
//   KH_SESSOES     rodadas, sessões simultâneas        (padrão: 10,30)
//   KH_REPETICOES  ondas por rodada                    (padrão: 3)
//   KH_ALUNOS      alunos da turma de teste            (padrão: 15)
//   KH_TURMA       turma real cujos relatórios são lidos (padrão: Adolescentes)
//   KH_ORIGEM      Origin das escritas                 (padrão: KH_BASE; só muda em teste local)
//   KH_INSEGURO=1  aceita certificado de desenvolvimento (só em teste local, nunca em produção)
//
// Como mede: antes do tempo contar, cada sessão faz o próprio login (a mesma conta de gestão,
// uma sessão por login) e cada sessão recebe a sua aula. Numa onda, as S sessões começam juntas,
// e cada uma faz em sequência: abrir a chamada (GET /api/aulas/{id}/chamada), salvar a chamada
// com todos os alunos (POST /api/aulas/{id}/presencas), e ler a frequência, o acompanhamento e
// o ranking de faltas da turma real nos últimos 90 dias. A primeira onda grava as presenças, as
// seguintes alteram as mesmas (como um professor que corrige a chamada). O tempo é do envio ao
// último byte da resposta. Erro = resposta fora de 2xx ou falha de conexão (tempo limite de 30 s).
// p95 pelo posto mais próximo: o valor na posição ceil(0,95 × n) da lista ordenada.

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { createInterface } from "node:readline";

const env = process.env;
const BASE = (env.KH_BASE ?? "https://koinoniahub.tech").replace(/\/+$/, "");
const ORIGEM = env.KH_ORIGEM ?? BASE;
const RODADAS = (env.KH_SESSOES ?? "10,30").split(",").map((s) => Number(s.trim())).filter((n) => n > 0);
const REPETICOES = Number(env.KH_REPETICOES ?? 3);
const ALUNOS = Number(env.KH_ALUNOS ?? 15);
const TURMA_REAL = env.KH_TURMA ?? "Adolescentes";
const TEMPO_LIMITE_MS = 30_000;
if (env.KH_INSEGURO === "1") env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

function falhar(mensagem) {
  console.error(mensagem);
  process.exit(1);
}

if (!RODADAS.length || !(REPETICOES > 0) || !(ALUNOS > 0)) falhar("KH_SESSOES, KH_REPETICOES e KH_ALUNOS precisam ser números positivos.");

function perguntar(texto, oculto = false) {
  return new Promise((ok) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (oculto) rl._writeToOutput = (s) => { if (s.includes(texto)) process.stdout.write(texto); };
    rl.question(texto, (resposta) => {
      rl.close();
      if (oculto) process.stdout.write("\n");
      ok(resposta);
    });
  });
}

// Uma requisição: devolve status (0 = falha de conexão), tempo em ms, corpo em texto e o cookie
// kh_token, se vier. O cookie nunca é impresso.
async function requisicao(metodo, caminho, { cookie, corpo } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (corpo !== undefined) headers["Content-Type"] = "application/json";
  if (metodo !== "GET") headers.Origin = ORIGEM;
  const inicio = performance.now();
  try {
    const r = await fetch(BASE + caminho, {
      method: metodo,
      headers,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
    const texto = await r.text();
    const ms = performance.now() - inicio;
    const token = r.headers.getSetCookie().map((c) => c.split(";")[0]).find((c) => c.startsWith("kh_token="));
    return { status: r.status, ms, texto, token };
  } catch {
    return { status: 0, ms: performance.now() - inicio, texto: "" };
  }
}

const ok = (r) => r.status >= 200 && r.status < 300;
function mensagemDe(r) {
  try { return JSON.parse(r.texto)?.mensagem ?? `HTTP ${r.status}`; } catch { return r.status ? `HTTP ${r.status}` : "falha de conexão"; }
}

// Passo da preparação: falha encerra a execução (o SQL de limpeza já tem o que foi criado).
async function exigir(descricao, promessa) {
  const r = await promessa;
  if (!ok(r)) throw new Error(`${descricao}: ${mensagemDe(r)}`);
  return r.texto ? JSON.parse(r.texto) : null;
}

async function entrar(email, senha) {
  const r = await requisicao("POST", "/api/auth/login", { corpo: { Email: email, Senha: senha } });
  if (r.status === 0) falhar("Não foi possível conectar ao servidor no login. Tente de novo em instantes.");
  if (r.status !== 200 || !r.token) falhar(`Login recusado (HTTP ${r.status}). Confira e-mail e senha.`);
  const dados = JSON.parse(r.texto);
  if (dados.termoPendente) falhar("A conta ainda não aceitou o termo vigente: aceite pela tela antes de medir.");
  return { cookie: r.token, pessoaId: dados.pessoaId };
}

async function sair(cookie) {
  await requisicao("POST", "/api/auth/logout", { cookie });
}

const doisDigitos = (n) => String(n).padStart(2, "0");
const diaLocal = (d) => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;

// ---- Registro do que foi gravado e SQL de limpeza ----------------------------------------
const agora = new Date();
const marca = `${diaLocal(agora).replaceAll("-", "")}-${doisDigitos(agora.getHours())}${doisDigitos(agora.getMinutes())}`;
const nomeTurma = `Teste de carga ${doisDigitos(agora.getDate())}/${doisDigitos(agora.getMonth() + 1)}/${agora.getFullYear()} ${doisDigitos(agora.getHours())}:${doisDigitos(agora.getMinutes())}`;
const arquivoSql = resolve(`carga-limpeza-${marca}.sql`);
const criados = { turmaId: null, materiaId: null, pessoas: [], aulas: [], presencasGravadas: 0 };

function gravarSql() {
  if (!criados.turmaId) return;
  const t = criados.turmaId;
  const nome = nomeTurma.replaceAll("'", "''");
  const pessoas = criados.pessoas.length ? criados.pessoas.join(", ") : "NULL";
  const linhas = [
    `-- Limpeza dos dados gravados por medir-simultaneo.mjs em ${agora.toLocaleString("pt-BR")}.`,
    `-- Turma de teste "${nomeTurma}" (id ${t}). Rodar inteiro: tudo ou nada.`,
    `-- Aulas: ${criados.aulas.length} | pessoas: ${criados.pessoas.length} | presenças gravadas (aprox.): ${criados.presencasGravadas}`,
    "BEGIN;",
    "DO $$ BEGIN",
    `  IF NOT EXISTS (SELECT 1 FROM "Departamentos" WHERE "Id" = ${t} AND "Nome" = '${nome}') THEN`,
    "    RAISE EXCEPTION 'Turma de teste não encontrada com este id e nome: nada foi apagado.';",
    "  END IF;",
    "END $$;",
    `DELETE FROM "Presencas" WHERE "AulaId" IN (SELECT a."Id" FROM "Aulas" a JOIN "Materias" m ON m."Id" = a."MateriaId" WHERE m."DepartamentoId" = ${t});`,
    `DELETE FROM "Aulas" WHERE "MateriaId" IN (SELECT "Id" FROM "Materias" WHERE "DepartamentoId" = ${t});`,
    `DELETE FROM "AlunosDepartamentos" WHERE "DepartamentoId" = ${t};`,
    `DELETE FROM "Atribuicoes" WHERE "DepartamentoId" = ${t};`,
    `DELETE FROM "Materias" WHERE "DepartamentoId" = ${t};`,
    `DELETE FROM "Departamentos" WHERE "Id" = ${t};`,
    `DELETE FROM "Pessoas" WHERE "Id" IN (${pessoas}) AND "Nome" LIKE '% teste de carga ${marca}';`,
    "COMMIT;",
    "",
  ];
  writeFileSync(arquivoSql, linhas.join("\n"), "utf8");
}

async function prepararTurma(cookie) {
  const turma = await exigir("Criar a turma de teste", requisicao("POST", "/api/departamentos", {
    cookie,
    corpo: { Nome: nomeTurma, Tipo: "EBD", Descricao: `Criada por medir-simultaneo.mjs (${marca}). Remover com ${arquivoSql.split(/[\\/]/).pop()}.` },
  }));
  criados.turmaId = turma.id;
  gravarSql();

  const materia = await exigir("Criar a matéria", requisicao("POST", "/api/materias", {
    cookie, corpo: { Nome: "Teste de carga", DepartamentoId: turma.id },
  }));
  criados.materiaId = materia.id;

  const criarPessoa = async (nome) => {
    const p = await exigir(`Criar ${nome}`, requisicao("POST", "/api/pessoas", { cookie, corpo: { Nome: nome, Situacao: "Ativo" } }));
    criados.pessoas.push(p.id);
    gravarSql();
    return p.id;
  };
  const professorId = await criarPessoa(`Professor teste de carga ${marca}`);
  await exigir("Atribuir o professor", requisicao("POST", "/api/atribuicoes", {
    cookie, corpo: { PessoaId: professorId, DepartamentoId: turma.id, Funcao: "Professor" },
  }));

  const matriculas = [];
  for (let i = 1; i <= ALUNOS; i++) {
    const pessoaId = await criarPessoa(`Aluno ${doisDigitos(i)} teste de carga ${marca}`);
    await exigir(`Matricular o aluno ${i}`, requisicao("POST", `/api/departamentos/${turma.id}/matriculas`, {
      cookie, corpo: { PessoaId: pessoaId },
    }));
  }
  const alunos = await exigir("Listar os alunos da turma de teste", requisicao("GET", `/api/departamentos/${turma.id}/alunos`, { cookie }));
  for (const a of alunos) matriculas.push(a.matriculaId);
  if (matriculas.length !== ALUNOS) throw new Error(`A turma de teste ficou com ${matriculas.length} matrículas, esperado ${ALUNOS}.`);
  return { turmaId: turma.id, materiaId: materia.id, professorId, matriculas };
}

async function criarAulas(cookie, prep, quantidade, rotulo) {
  const ids = [];
  for (let i = 1; i <= quantidade; i++) {
    const aula = await exigir(`Criar a aula ${i} (${rotulo})`, requisicao("POST", "/api/aulas", {
      cookie,
      corpo: { Data: new Date().toISOString(), Tema: `Teste de carga, ${rotulo}, sessão ${i}`, MateriaId: prep.materiaId, ProfessorId: prep.professorId },
    }));
    ids.push(aula.id);
    criados.aulas.push(aula.id);
    gravarSql();
  }
  return ids;
}

// ---- Medida ------------------------------------------------------------------------------
const OPERACOES = [
  "Abrir a chamada (RF32)",
  "Salvar a chamada (RF32)",
  "Frequência da turma (RF35)",
  "Acompanhamento (RF36)",
  "Ranking de faltas (RF37)",
];

async function sessao(cookie, aulaId, matriculas, indice, onda, periodo, turmaRealId, registrar) {
  registrar(0, await requisicao("GET", `/api/aulas/${aulaId}/chamada`, { cookie }));
  const itens = matriculas.map((m, k) => ({ AlunoDepartamentoId: m, Presente: (k + indice + onda) % 4 !== 0 }));
  const salvar = await requisicao("POST", `/api/aulas/${aulaId}/presencas`, { cookie, corpo: { Itens: itens, QuantidadeVisitantes: 0 } });
  registrar(1, salvar);
  if (ok(salvar) && onda === 1) criados.presencasGravadas += itens.length;
  const q = `departamentoId=${turmaRealId}&dataInicio=${periodo.inicio}&dataFim=${periodo.fim}`;
  registrar(2, await requisicao("GET", `/api/relatorios/ebd/frequencia-turma?${q}`, { cookie }));
  registrar(3, await requisicao("GET", `/api/relatorios/ebd/acompanhamento?${q}`, { cookie }));
  registrar(4, await requisicao("GET", `/api/relatorios/ebd/ranking-faltas?${q}`, { cookie }));
}

function estatistica(tempos) {
  const t = [...tempos].sort((a, b) => a - b);
  const n = t.length;
  if (!n) return { n: 0 };
  const mediana = n % 2 ? t[(n - 1) / 2] : (t[n / 2 - 1] + t[n / 2]) / 2;
  const p95 = t[Math.ceil(0.95 * n) - 1];
  return { n, mediana, p95, maximo: t[n - 1] };
}

const s3 = (ms) => (ms / 1000).toFixed(3);
const coluna = (texto, largura) => String(texto).padEnd(largura);
const colunaD = (texto, largura) => String(texto).padStart(largura);

async function rodada(S, prep, cookieAdmin, emailSenha, periodo, turmaRealId) {
  const aulas = await criarAulas(cookieAdmin, prep, S, `${S} sessões`);
  const sessoes = [];
  for (let i = 0; i < S; i++) sessoes.push(await entrar(...emailSenha));

  const tempos = OPERACOES.map(() => []);
  const erros = OPERACOES.map(() => 0);
  const codigos = new Map();
  const registrar = (op, r) => {
    tempos[op].push(r.ms);
    if (!ok(r)) {
      erros[op]++;
      const chave = `${OPERACOES[op]}: ${r.status || "conexão"}`;
      codigos.set(chave, (codigos.get(chave) ?? 0) + 1);
    }
  };
  const ondas = [];
  for (let onda = 1; onda <= REPETICOES; onda++) {
    const inicio = performance.now();
    await Promise.all(sessoes.map((s, i) => sessao(s.cookie, aulas[i], prep.matriculas, i, onda, periodo, turmaRealId, registrar)));
    ondas.push(performance.now() - inicio);
  }
  for (const s of sessoes) await sair(s.cookie);

  console.log(`\n### ${S} sessões simultâneas (${REPETICOES} ondas, ${S * REPETICOES} medidas por operação)\n`);
  console.log(`| ${coluna("Operação", 28)} | ${colunaD("n", 3)} | ${colunaD("mediana (s)", 11)} | ${colunaD("p95 (s)", 7)} | ${colunaD("máximo (s)", 10)} | ${colunaD("erros", 5)} |`);
  console.log(`| ${"-".repeat(28)} | ${"-".repeat(3)} | ${"-".repeat(11)} | ${"-".repeat(7)} | ${"-".repeat(10)} | ${"-".repeat(5)} |`);
  OPERACOES.forEach((nome, op) => {
    const e = estatistica(tempos[op]);
    console.log(`| ${coluna(nome, 28)} | ${colunaD(e.n, 3)} | ${colunaD(s3(e.mediana), 11)} | ${colunaD(s3(e.p95), 7)} | ${colunaD(s3(e.maximo), 10)} | ${colunaD(erros[op], 5)} |`);
  });
  console.log(`\nDuração de cada onda (todas as sessões até a última resposta): ${ondas.map((ms) => `${s3(ms)} s`).join(" · ")}`);
  if (codigos.size) {
    console.log("Erros por operação e código:");
    for (const [chave, n] of codigos) console.log(`  ${chave} (${n}x)`);
  }
}

// ---- Execução ----------------------------------------------------------------------------
const email = env.KH_EMAIL || (await perguntar("E-mail da conta admin de teste: "));
const senha = env.KH_SENHA || (await perguntar("Senha: ", true));
const admin = await entrar(email, senha);

let falhou = false;
const encerrarPorSinal = () => { gravarSql(); console.error(`\nInterrompido. Dados gravados até aqui: ${criados.turmaId ? arquivoSql : "nenhum"}`); process.exit(130); };
process.on("SIGINT", encerrarPorSinal);

try {
  const turmas = await exigir("Listar as turmas", requisicao("GET", "/api/departamentos", { cookie: admin.cookie }));
  const turmaReal = turmas.find((t) => t.nome === TURMA_REAL);
  if (!turmaReal) throw new Error(`Turma "${TURMA_REAL}" não encontrada para esta conta.`);
  const hoje = new Date();
  const inicio90 = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 90);
  const periodo = { inicio: diaLocal(inicio90), fim: diaLocal(hoje) };

  console.log(`Cenário simultâneo: ${BASE}`);
  console.log(`Data e hora: ${hoje.toLocaleString("pt-BR")} | cliente: ${process.platform}, Node ${process.version} | rodadas: ${RODADAS.join(" e ")} sessões, ${REPETICOES} ondas cada`);
  console.log(`Relatórios lidos: turma ${TURMA_REAL} (id ${turmaReal.id}), ${periodo.inicio} a ${periodo.fim} | turma de teste: ${ALUNOS} alunos`);

  const prep = await prepararTurma(admin.cookie);
  console.log(`Turma de teste criada: "${nomeTurma}" (id ${prep.turmaId}) | limpeza: ${arquivoSql}`);
  for (const S of RODADAS) await rodada(S, prep, admin.cookie, [email, senha], periodo, turmaReal.id);
} catch (e) {
  falhou = true;
  console.error(`\nA execução parou: ${e.message}`);
} finally {
  gravarSql();
  await sair(admin.cookie);
}

console.log("\nLimite das RNFs de desempenho: 3 s por operação, em condições normais de uso.");
if (criados.turmaId) {
  console.log(`Gravado: turma "${nomeTurma}" (id ${criados.turmaId}), 1 matéria, ${criados.pessoas.length} pessoas, ${criados.pessoas.length} vínculos (1 atribuição e as matrículas), ${criados.aulas.length} aulas Em aberto e cerca de ${criados.presencasGravadas} presenças.`);
  console.log(`Remoção: ${arquivoSql} (instruções no README.md de deploy/desempenho).`);
}
process.exit(falhou ? 1 : 0);
