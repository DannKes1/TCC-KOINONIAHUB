import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { apiURL } from "./apoio/ambiente";
import { criarPessoa, criarUsuario, login, novoClienteApi } from "./apoio/api";
import { dialogoCabeNaTela, focoSemContornoNoDialogo } from "./apoio/celular";
import { ARQUIVO_ESTADO_ADMIN, emailE2E, lerSemente } from "./apoio/semente";

// E2E-M4 — Diálogos dentro da tela (Corretiva G5; RNFs "a interface deve ser
// responsiva"). Roda só no projeto "mobile". A 360, 430 e 1024 px, abre cada diálogo
// do sistema (Pessoas: nova, editar, parentescos com um vínculo, histórico de presenças
// e importar CSV; Usuários: novo, editar e convite; Turma: nova e editar; Matéria; Aula;
// Atribuição: nova e editar; Matrícula: matricular, responsáveis e histórico) e confere
// com `dialogoCabeNaTela`: a página sem rolagem horizontal, o diálogo inteiro na janela
// e nada dentro dele passando das bordas ou rolando para o lado. Igreja e Meus Dados são
// páginas, conferidas pelo critério do documento. Até a G5 o diálogo de Pessoas tinha
// quatro colunas fixas e, a 360 px, o conteúdo de 794 px rolava dentro do diálogo sem
// alargar a página: a conferência só do documento não pegava o defeito.
test.describe("E2E-M4 celular — diálogos dentro da tela", () => {
  test.use({ storageState: ARQUIVO_ESTADO_ADMIN });
  test.setTimeout(240_000);

  test("todos os diálogos a 360, 430 e 1024 px", async ({ page }) => {
    const { turma, admin, id } = lerSemente();
    const emailConvite = emailE2E("convite.m4", id);

    // Um vínculo para a tabela de Parentescos e uma conta com convite pendente.
    const api = await novoClienteApi(apiURL);
    try {
      await login(api, admin.email, admin.senha);
      const pessoa = await criarPessoa(api, `Convite M4 ${id}`, emailConvite);
      await criarUsuario(api, { pessoaId: pessoa.id, email: emailConvite, perfil: "Usuario" });
      const pessoas = (await (await api.get("/api/pessoas")).json()) as { id: number; nome: string }[];
      const pessoaAdmin = pessoas.find((p) => p.nome === admin.nome)!;
      const vinculo = await api.post(`/api/pessoas/${pessoaAdmin.id}/parentescos`, {
        data: { ParenteId: pessoa.id, TipoRelacionamento: "Responsável" },
      });
      expect(vinculo.ok(), "vínculo de parentesco do E2E-M4").toBeTruthy();
    } finally {
      await api.dispose();
    }

    for (const largura of [360, 430, 1024]) {
      await page.setViewportSize({ width: largura, height: largura === 1024 ? 768 : 640 });
      const compacta = largura <= 768;

      await page.goto("/pessoas");
      await carregado(page);
      // Revisão de usabilidade (13/12/2026): no celular, Pessoas em cartões; Parentescos e
      // Histórico no ⋮ da pessoa; Importar CSV no ⋮ do cabeçalho.
      await page.locator("#pessoas-filtro-busca").fill(admin.nome);
      const linhaAdmin = compacta
        ? page.getByTestId("pessoa-cartao").filter({ hasText: admin.nome })
        : page.locator("tr", { hasText: admin.nome });
      await abrirEConferir(page, page.getByTestId("pessoa-nova"), "Nova pessoa");
      await abrirEConferir(page, linhaAdmin.getByTestId("pessoa-editar"), "Editar pessoa");
      await linhaAdmin.getByTestId("menu-acoes").click();
      await abrirEConferir(page, page.getByRole("menuitem", { name: "Parentescos" }), "Parentescos");
      await linhaAdmin.getByTestId("menu-acoes").click();
      await abrirEConferir(page, page.getByRole("menuitem", { name: "Histórico de presenças" }), "Histórico de presenças");
      await abrirEConferir(page, page.getByTestId("pessoa-importar"), "Importar CSV");

      await page.goto("/usuarios");
      await carregado(page);
      await abrirEConferir(page, page.getByTestId("usuario-novo"), "Novo usuário");
      await abrirEConferir(page, page.getByTestId("usuario-editar").first(), "Editar usuário");
      // Revisão de usabilidade (13/12/2026): o link sai do ⋮ da conta e pede confirmação
      // (decisão I); a confirmação também é conferida dentro da tela.
      await page.locator("#usuario-filtro-busca").fill(emailConvite);
      const contaConvite = compacta
        ? page.getByTestId("usuario-cartao").filter({ hasText: emailConvite })
        : page.locator("tr", { hasText: emailConvite });
      // Ajuste de 14/12/2026: com uma ação só, o ⋮ vira botão direto na linha.
      await contaConvite.getByTestId("usuario-convite").click();
      await dialogoCabeNaTela(page, "Confirmação do novo link");
      await page.getByRole("button", { name: "Gerar novo link" }).click();
      // O diálogo do link abre enquanto a confirmação sai: espera a confirmação sumir e o
      // foco chegar ao botão de fechar do diálogo novo antes de conferir.
      await expect(page.locator(".p-confirmdialog")).toHaveCount(0);
      await expect(page.getByRole("dialog", { name: /^Link de acesso de/ })).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => document.activeElement?.classList.contains("p-dialog-close-button") ?? false))
        .toBe(true);
      await dialogoCabeNaTela(page, "Link de acesso");
      await focoSemContornoNoDialogo(page, "Link de acesso");
      await page.keyboard.press("Escape");
      await expect(page.locator(".p-dialog")).toHaveCount(0);

      await page.goto("/departamentos");
      await carregado(page);
      await abrirEConferir(page, page.getByTestId("turma-nova"), "Nova turma");
      // Revisão de usabilidade (TE1) e decisão do autor de 14/12/2026: o Editar da turma fica
      // no ⋮, no cartão do celular e na linha da tabela no computador.
      const linhaTurma = compacta
        ? page.getByTestId("turma-cartao").first()
        : page.locator(".p-datatable-tbody > tr").first();
      await linhaTurma.getByTestId("menu-acoes").click();
      await abrirEConferir(page, page.getByRole("menuitem", { name: "Editar" }), "Editar turma");

      await page.goto(`/departamentos/${turma.id}/materias`);
      await carregado(page);
      await abrirEConferir(page, page.getByTestId("materia-nova"), "Matéria");

      await page.goto(`/departamentos/${turma.id}/aulas`);
      await carregado(page);
      await abrirEConferir(page, page.getByTestId("aulas-nova"), "Aula");

      await page.goto(`/departamentos/${turma.id}/atribuicoes`);
      await carregado(page);
      await abrirEConferir(page, page.getByTestId("atribuicao-nova"), "Nova atribuição");
      await abrirEConferir(page, page.getByTestId("atribuicao-editar").first(), "Editar atribuição");

      await page.goto(`/departamentos/${turma.id}/matriculas`);
      await carregado(page);
      await abrirEConferir(page, page.getByTestId("matricula-nova"), "Matricular aluno");
      await abrirEConferir(page, page.getByTestId("aluno-responsaveis").first(), "Responsáveis");
      // Revisão de usabilidade (13/12/2026): também no computador o histórico fica no ⋮.
      await page.getByTestId("menu-acoes").first().click();
      await abrirEConferir(
        page,
        page.getByRole("menuitem", { name: "Histórico de presenças" }),
        "Histórico da matrícula",
      );

      for (const rota of ["/igreja", "/meus-dados"]) {
        await page.goto(rota);
        await carregado(page);
        const medida = await page.evaluate(() => ({
          rolagem: document.documentElement.scrollWidth,
          visivel: document.documentElement.clientWidth,
        }));
        expect(medida.rolagem, `${rota} a ${largura} px`).toBeLessThanOrEqual(medida.visivel);
      }
    }
  });

  // R2-DG3 (17/12/2026): o campo com erro tem a borda vermelha, também quando está em foco (o
  // foco vai para o primeiro campo com erro). Texto, lista, data e senha. A regra existia desde a
  // revisão das telas, mas perdia para a regra geral dos campos, que usa !important.
  test("campo com erro com a borda vermelha: texto, lista, data e senha", async ({ page }) => {
    const { turma } = lerSemente();
    const VERMELHO = "rgb(176, 0, 32)";
    const salvar = () => page.locator(".p-dialog .p-dialog-footer .p-button").last().click();
    const bordaDoCampo = (rotulo: string) =>
      page.locator(".p-dialog div:has(> .erro-campo)", { has: page.locator("label", { hasText: rotulo }) })
        .first()
        .locator(":scope > .p-inputtext, :scope > .p-select, :scope > .p-datepicker .p-inputtext, :scope > .p-password .p-inputtext")
        .first();
    await page.setViewportSize({ width: 1024, height: 900 });

    await page.goto("/pessoas");
    await page.getByTestId("pessoa-nova").click();
    await salvar();
    const nome = page.locator("#pessoa-formulario-nome");
    await expect(nome).toBeFocused();
    await expect(nome, "texto em foco").toHaveCSS("border-top-color", VERMELHO);
    await page.keyboard.press("Escape");

    await page.goto("/usuarios");
    await page.getByTestId("usuario-novo").click();
    await page.locator("label[for=definirSenhaManual]").click();
    await page.locator(".p-dialog .p-password input").first().fill("abc ");
    await salvar();
    await expect(bordaDoCampo("Pessoa"), "lista").toHaveCSS("border-top-color", VERMELHO);
    await expect(bordaDoCampo("Senha inicial"), "senha").toHaveCSS("border-top-color", VERMELHO);
    await page.keyboard.press("Escape");

    await page.goto(`/departamentos/${turma.id}/aulas`);
    await page.getByRole("button", { name: "Nova aula" }).first().click();
    await page.locator(".p-dialog .p-datepicker input").first().fill("");
    await page.locator(".p-dialog-title").click();
    await salvar();
    await expect(bordaDoCampo("Data"), "data").toHaveCSS("border-top-color", VERMELHO);
  });
});

async function carregado(page: Page) {
  await expect(page.locator(".pi-spin.pi-spinner")).toHaveCount(0);
}

async function abrirEConferir(page: Page, botao: Locator, nome: string) {
  await botao.click();
  await dialogoCabeNaTela(page, nome);
  await focoSemContornoNoDialogo(page, nome);
  await page.keyboard.press("Escape");
  const fechou = await expect(page.locator(".p-dialog"))
    .toHaveCount(0, { timeout: 1500 })
    .then(
      () => true,
      () => false,
    );
  if (!fechou) await page.locator(".p-dialog .p-dialog-close-button").last().click();
  await expect(page.locator(".p-dialog")).toHaveCount(0);
}
