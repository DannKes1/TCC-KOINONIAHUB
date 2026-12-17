import { expect, test } from "@playwright/test";

import { apiURL } from "./apoio/ambiente";
import { login, novoClienteApi, obterChamada } from "./apoio/api";
import { ARQUIVO_ESTADO_ADMIN, lerSemente } from "./apoio/semente";

// E2E-06 — Reabertura pelo Admin (registro do projeto, 7.3; CSU11 FA3; RF33, RNFs 33.5/33.6). Desktop.
// A semente deixa uma aula Consolidada de uma semana atrás com A e B presentes e C
// ausente; os alunos entram com data de entrada anterior a ela (RF27). O Admin reabre pela
// aba Aulas: a aula volta para Em aberto e, por ser de data já ocorrida, aparece como
// pendente de fechamento (RNF 31.3); os registros continuam lá; ele corrige C e consolida
// de novo.

test.use({ storageState: ARQUIVO_ESTADO_ADMIN });

test("E2E-06 reabertura: Admin reabre aula consolidada, presenças preservadas, corrige uma e consolida de novo", async ({ page }) => {
  const { admin, turmaReabertura: turma } = lerSemente();
  const [alunoA, alunoB, alunoC] = turma.alunos;

  await page.goto(`/departamentos/${turma.id}/aulas`);
  const linhaAula = page.locator("tr", { hasText: turma.tema });
  await expect(linhaAula.getByTestId("tag-situacao")).toHaveText("Consolidada");
  // Ajuste A4: na aula Consolidada o botão principal é "Ver presenças", em uma
  // linha só e com o ⋮ na mesma altura.
  const botaoPrincipal = linhaAula.getByTestId("aula-chamada");
  await expect(botaoPrincipal).toHaveText(/^\s*Ver presenças\s*$/);
  const caixaBotao = (await botaoPrincipal.boundingBox())!;
  const caixaMenu = (await linhaAula.getByTestId("menu-acoes").boundingBox())!;
  expect(caixaBotao.height, "botão principal em uma linha").toBeLessThanOrEqual(44);
  // Botão e ⋮ centrados na mesma linha. Antes do ajuste A4, a diferença de centros
  // medida era 0 px a 1366, 1280 e 360 px; 1 px de folga para arredondamento.
  const diferencaCentros = Math.abs(
    caixaBotao.y + caixaBotao.height / 2 - (caixaMenu.y + caixaMenu.height / 2),
  );
  expect(diferencaCentros, "⋮ na mesma linha do botão").toBeLessThanOrEqual(1);

  // O botão abre as presenças registradas (CSU09 FA4); o ⋮ não repete o item.
  await botaoPrincipal.click();
  await page.waitForURL((url) => url.pathname === `/aulas/${turma.aulaId}/presencas`);
  await expect(page.getByTestId("presencas-indicadores")).toBeVisible();
  await page.goBack();
  await expect(linhaAula.getByTestId("tag-situacao")).toHaveText("Consolidada");

  // ⋮ → Reabrir aula → confirmação que promete preservar os registros. "Reabrir aula" é a
  // única ação que fica no ⋮ mesmo sozinha (decisão do autor de 16/12/2026).
  await linhaAula.getByTestId("menu-acoes").click();
  await expect(page.getByRole("menuitem", { name: "Ver presenças registradas" })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Reabrir aula" }).click();
  const confirmacao = page.locator(".p-confirmdialog");
  await expect(confirmacao).toContainText("os registros de presença serão preservados");
  await confirmacao.getByRole("button", { name: "Reabrir" }).click();
  await expect(page.getByText("Aula reaberta. A situação voltou para Em aberto.")).toBeVisible();
  await expect(linhaAula.getByTestId("tag-situacao")).toHaveText("Em aberto");
  // Aula de uma semana atrás: Em aberto e pendente de fechamento (RNF 31.3).
  await expect(linhaAula.getByTestId("tag-pendente")).toBeVisible();

  // Chamada reaberta: A e B presentes, C ausente, ninguém "sem registro".
  await linhaAula.getByTestId("aula-chamada").click();
  await page.waitForURL((url) => url.pathname === `/aulas/${turma.aulaId}/chamada`);
  const linhas = page.getByTestId("chamada-lista").getByTestId("chamada-linha");
  await expect(linhas).toHaveCount(3);
  const caixa = (nome: string) => linhas.filter({ hasText: nome }).getByTestId("chamada-presente").locator("input");
  await expect(caixa(alunoA!.nome)).toBeChecked();
  await expect(caixa(alunoB!.nome)).toBeChecked();
  await expect(caixa(alunoC!.nome)).not.toBeChecked();
  await expect(page.getByTestId("chamada-contador")).toHaveText("Presentes: 2 de 3");
  await expect(page.locator(".linha-chamada-sem-registro")).toHaveCount(0);
  await expect(caixa(alunoC!.nome)).toBeEnabled();

  // Correção: C passa a presente; Consolidar salva e consolida.
  await linhas.filter({ hasText: alunoC!.nome }).getByTestId("chamada-nome").click();
  await expect(page.getByTestId("chamada-contador")).toHaveText("Presentes: 3 de 3");
  await page.getByTestId("chamada-consolidar").click();
  await expect(confirmacao).toContainText("A chamada será salva e consolidada");
  await confirmacao.getByRole("button", { name: "Salvar e consolidar" }).click();
  await expect(page.getByText("Aula consolidada com sucesso.")).toBeVisible();
  await expect(page.getByTestId("tag-situacao").first()).toHaveText("Consolidada");
  // Revisão de usabilidade (13/12/2026): na aula fechada, a etiqueta Presente no lugar
  // da caixa desabilitada.
  await expect(caixa(alunoC!.nome)).toHaveCount(0);
  await expect(linhas.filter({ hasText: alunoC!.nome }).getByTestId("chamada-situacao")).toHaveText("Presente");

  // Na API: Consolidada, os três registrados e presentes.
  const api = await novoClienteApi(apiURL);
  try {
    await login(api, admin.email, admin.senha);
    const aula = await (await api.get(`/api/aulas/${turma.aulaId}`)).json();
    expect(aula.situacao).toBe("Consolidada");
    const chamada = (await obterChamada(api, turma.aulaId)).sort((a, b) => a.nomeAluno.localeCompare(b.nomeAluno, "pt-BR"));
    expect(chamada.map((l) => [l.nomeAluno, l.registrado, l.presente])).toEqual([
      [alunoA!.nome, true, true],
      [alunoB!.nome, true, true],
      [alunoC!.nome, true, true],
    ]);
  } finally {
    await api.dispose();
  }
});
