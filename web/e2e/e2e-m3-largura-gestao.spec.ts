import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { apiURL, baseURL } from "./apoio/ambiente";
import { login, novoClienteApi } from "./apoio/api";
import { botoesLinkLegiveis } from "./apoio/botoes";
import { semRolagemHorizontal } from "./apoio/celular";
import { criarDadosLargos } from "./apoio/dadosLargos";
import type { DadosLargos } from "./apoio/dadosLargos";
import { ARQUIVO_ESTADO_ADMIN, ARQUIVO_ESTADO_ALUNO, ARQUIVO_ESTADO_PROFESSOR, lerSemente } from "./apoio/semente";

// E2E-M3 — Ausência de rolagem horizontal nas telas de gestão (Entrega G; RNFs "a
// interface deve ser responsiva"). Roda só no projeto "mobile". Critério: a 360 px,
// em /termo, no Painel de gestão (visão rápida e resumo por turma em cartões), em
// Usuários e em Atribuições, nem a página nem o <main> nem qualquer container interno
// rola para o lado — a exceção é a tabela, que rola dentro do próprio cartão
// (`estrito: false` libera só `.p-datatable-table-container`). O segundo caso repete
// Usuários e Atribuições com a janela em 1024 e 1200 px, onde os filtros ficavam
// espremidos: campo Buscar com largura útil e os dois botões inteiros dentro da janela.
// A espera pelo fim do carregamento usa o spinner que existe de fato (`pi-spin
// pi-spinner`, do LoadingOverlay e dos botões com `:loading`) e a primeira linha da
// tabela, que a semente garante (aulas e turmas no Painel, o Admin em Usuários, o
// professor em Atribuições).
test.describe("E2E-M3 celular — telas de gestão sem rolagem horizontal", () => {
  test.use({ storageState: ARQUIVO_ESTADO_ADMIN });

  test("/termo, Painel, Usuários e Atribuições a 360 px", async ({ page }) => {
    const { turma } = lerSemente();

    // Testes manuais das telas 8 a 11 (16/12/2026): com o aceite já registrado, /termo leva à
    // consulta dentro do sistema, com o texto inteiro, sem rolagem interna.
    await page.goto("/termo");
    await page.waitForURL((url) => url.pathname === "/meus-dados/termo");
    await expect(page.getByTestId("termo-texto")).toBeVisible();
    const rolagemInterna = await page.getByTestId("termo-texto").evaluate((el) => el.scrollHeight - el.clientHeight);
    expect(rolagemInterna, "texto do termo sem rolagem interna a 360 px").toBeLessThanOrEqual(1);
    await semRolagemHorizontal(page, "/meus-dados/termo");

    await page.goto("/");
    await expect(page.locator("h2.page-header-titulo")).toContainText("Painel");
    await expect(page.getByTestId("painel-gestao-tabelas")).toBeVisible();
    // Grupo 6a: a 360 px o resumo por turma vem em cartões (sem tabela).
    await expect(page.locator(".pi-spin.pi-spinner")).toHaveCount(0);
    await expect(page.getByTestId("painel-gestao-turma").first()).toBeVisible();
    await expect(page.getByTestId("painel-gestao-visao-rapida")).toBeVisible();
    await botoesLinkLegiveis(page.getByTestId("painel-gestao"));
    await semRolagemHorizontal(page, "Painel de gestão", { estrito: false });

    await page.goto("/usuarios");
    await expect(page.locator("h2.page-header-titulo")).toContainText("Usuários");
    await carregado(page);
    await semRolagemHorizontal(page, "Usuários", { estrito: false });

    await page.goto(`/departamentos/${turma.id}/atribuicoes`);
    await expect(page.getByTestId("turma-aba-atribuicoes")).toBeVisible();
    await expect(page.locator("#atribuicao-filtro-busca")).toBeVisible();
    await carregado(page);
    await semRolagemHorizontal(page, "Atribuições", { estrito: false });
  });

  test("Usuários e Atribuições a 1024 e 1200 px: filtros inteiros na janela", async ({ page }) => {
    const { turma } = lerSemente();

    for (const largura of [1024, 1200]) {
      await page.setViewportSize({ width: largura, height: 768 });

      await page.goto("/usuarios");
      await expect(page.locator("h2.page-header-titulo")).toContainText("Usuários");
      await carregado(page);
      await semRolagemHorizontal(page, `Usuários a ${largura} px`, { estrito: false });
      expect((await page.locator("#usuario-filtro-busca").boundingBox())!.width).toBeGreaterThanOrEqual(200);

      await page.goto(`/departamentos/${turma.id}/atribuicoes`);
      await expect(page.getByTestId("turma-aba-atribuicoes")).toBeVisible();
      await carregado(page);
      await semRolagemHorizontal(page, `Atribuições a ${largura} px`, { estrito: false });

      // O campo Buscar com largura útil (com o CSS anterior: 26 px a 1024 px e ~90 px a
      // 1200 px) e o último filtro (Situação) inteiro dentro da janela. Desde a revisão de
      // usabilidade (13/12/2026) os filtros valem na hora, sem Aplicar e Limpar.
      expect((await page.locator("#atribuicao-filtro-busca").boundingBox())!.width).toBeGreaterThanOrEqual(200);
      const situacao = await page.getByTestId("atribuicoes-filtro-situacao").boundingBox();
      expect(situacao).not.toBeNull();
      expect(situacao!.x + situacao!.width).toBeLessThanOrEqual(largura);
      await expect(page.getByTestId("atribuicoes-aplicar-filtros")).toHaveCount(0);
    }
  });
});

test.describe("E2E-M3 telas largas — largura máxima do conteúdo", () => {
  test.use({ storageState: ARQUIVO_ESTADO_ADMIN });

  // Testes manuais das telas 8 a 11 (16/12/2026): a consulta do Termo (já aceito) mostra o
  // texto inteiro num cartão mais largo que o do aceite (560 px), com a página rolando.
  test("consulta do Termo a 1366 px: dentro do sistema, texto inteiro e igual ao da API", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/meus-dados");
    await page.getByTestId("meus-dados-ver-termo").click();
    await page.waitForURL((url) => url.pathname === "/meus-dados/termo");
    await expect(page.locator("h2.page-header-titulo")).toHaveText("Termo de Uso e Sigilo");
    await expect(page.locator("aside.sidebar-desktop a.sidebar-link.ativo")).toHaveText(/Meus Dados/);
    await expect(page.getByTestId("termo-consulta-aceite")).toContainText("Versão");

    const texto = page.getByTestId("termo-texto");
    await expect(texto).toBeVisible();
    expect(await texto.evaluate((el) => el.scrollHeight - el.clientHeight), "sem rolagem interna").toBeLessThanOrEqual(1);
    expect((await texto.boundingBox())!.width, "coluna de leitura de até 760 px").toBeLessThanOrEqual(760);

    // O texto da tela, linha a linha, é o da versão vigente da API (só as quebras de linha
    // viram espaço entre linhas e blocos).
    const vigente = await page.evaluate(async () => (await (await fetch("/api/termo/vigente")).json()).texto as string);
    const linhasNaTela = await texto.getByTestId("termo-linha").evaluateAll((els) => els.map((el) => el.textContent));
    expect(linhasNaTela).toEqual(vigente.split(/\r?\n/).filter((l) => l.trim() !== ""));
    await expect(texto.locator('[role="list"] [role="listitem"]')).toHaveCount(8);

    await page.locator(".page-header-voltar").click();
    await page.waitForURL((url) => url.pathname === "/meus-dados");
  });

  // Testes manuais das telas 8 a 11 (16/12/2026): a moldura das telas públicas tem as
  // proporções de antes (a marca com metade da janela), e a arte e os textos da marca não são
  // comprimidos nem quebrados.
  test("login a 1024 e 1366 px: marca com metade da janela e slogan em uma linha", async ({ browser }) => {
    // Contexto sem sessão (o login leva ao Painel quem já entrou) e de computador: o contexto
    // novo herdaria a sessão do Admin e a emulação de celular deste projeto.
    const contexto = await browser.newContext({
      baseURL,
      ignoreHTTPSErrors: true,
      storageState: { cookies: [], origins: [] },
      isMobile: false,
      hasTouch: false,
      deviceScaleFactor: 1,
    });
    const pagina = await contexto.newPage();
    try {
      for (const largura of [1024, 1366]) {
        await pagina.setViewportSize({ width: largura, height: 768 });
        await pagina.goto("/login");
        await expect(pagina.locator(".login-marca-slogan")).toBeVisible();
        const marca = (await pagina.locator(".login-marca").boundingBox())!;
        expect(marca.width, `marca com metade da janela a ${largura} px`).toBeGreaterThanOrEqual(largura / 2 - 2);
        for (const seletor of [".login-marca-titulo", ".login-marca-slogan"]) {
          const linhas = await pagina.locator(seletor).evaluate(
            (el) => {
              const estilo = getComputedStyle(el);
              const linha = parseFloat(estilo.lineHeight) || parseFloat(estilo.fontSize) * 1.25;
              return el.getBoundingClientRect().height / linha;
            },
          );
          expect(linhas, `${seletor} em uma linha a ${largura} px`).toBeLessThan(1.5);
        }
      }
    } finally {
      await contexto.close();
    }
  });

  // Revisão de usabilidade (13/12/2026) e decisão do autor de 14/12/2026: a página para em
  // 1600 px, alinhada ao menu (começa logo depois do respiro do <main>). A 1920 px a tabela usa
  // a largura toda (mais que os 1440 px de antes). A 2560 px a página para no limite e sobra
  // espaço à direita.
  test("Usuários a 1920 e 2560 px: página com até 1600 px, alinhada ao menu", async ({ page }) => {
    for (const largura of [1920, 2560]) {
      await page.setViewportSize({ width: largura, height: 1080 });
      await page.goto("/usuarios");
      await expect(page.locator("h2.page-header-titulo")).toContainText("Usuários");
      await carregado(page);

      const main = (await page.locator("main.conteudo").boundingBox())!;
      const pagina = (await page.locator("main.conteudo > *").first().boundingBox())!;
      expect(pagina.width, `largura da página a ${largura} px`).toBeLessThanOrEqual(1600);
      expect(pagina.x - main.x, "alinhada ao menu, depois do respiro do <main>").toBeLessThanOrEqual(40);
      if (largura === 1920) {
        expect(pagina.width, "a 1920 px a página passa dos 1440 px de antes").toBeGreaterThan(1440);
      } else {
        expect(main.width - pagina.width, "sobra espaço à direita a 2560 px").toBeGreaterThan(100);
      }
    }
  });

  // Testes manuais de 14 e 15/12/2026 e item 6 de 18/12/2026: nenhuma tabela rola para o lado a
  // 1366 px. Os filtros que acrescentam coluna ou ação entram com dados que os ativam,
  // criados pela API com nomes longos (`criarDadosLargos`): matrícula inativada, atribuição
  // encerrada, matéria, pessoa e conta inativas, e uma turma de Relatórios com aulas Consolidadas,
  // alunos críticos com motivos, aula pendente, o Admin como Auxiliar e o aluno da semente. Toda
  // tabela medida precisa ter linha antes da medida: tabela vazia não prova nada. Até 18/12/2026 o
  // caso só via a aba padrão dos Relatórios, porque abria com `departamentoId`, que a tela ignora, e
  // o Acompanhamento rolava a 1366 px sem o teste ver. Entre 769 e 1365 px a tabela pode rolar
  // dentro do próprio quadro: essa faixa não é atendida (o sistema é para celular e computador).
  test("tabelas a 1366 px sem rolagem lateral, com linhas", async ({ page, browser }) => {
    test.setTimeout(240_000);
    const { turma, turmaReabertura, admin, professor, aluno, id } = lerSemente();
    const api = await novoClienteApi(apiURL);
    let dados: DadosLargos;
    try {
      await login(api, admin.email, admin.senha);
      dados = await criarDadosLargos(api, { id, professor, aluno, admin });
    } finally {
      await api.dispose();
    }
    const { turmaLarga, turmaRelatorios, dataUltimaAula } = dados;

    const telas: [string, string][] = [
      [ARQUIVO_ESTADO_ADMIN, "/"],
      [ARQUIVO_ESTADO_ADMIN, "/pessoas?situacao=todas"],
      [ARQUIVO_ESTADO_ADMIN, "/pessoas?situacao=inativas"],
      [ARQUIVO_ESTADO_ADMIN, "/usuarios?situacao=todos"],
      [ARQUIVO_ESTADO_ADMIN, "/usuarios?situacao=inativos"],
      [ARQUIVO_ESTADO_ADMIN, "/departamentos?situacao=todas"],
      [ARQUIVO_ESTADO_ADMIN, "/minhas-turmas?situacao=todas"],
      [ARQUIVO_ESTADO_ADMIN, `/departamentos/${turmaReabertura.id}/aulas`],
      [ARQUIVO_ESTADO_ADMIN, `/departamentos/${turmaRelatorios.id}/aulas`],
      [ARQUIVO_ESTADO_ADMIN, `/departamentos/${turma.id}/matriculas?situacao=todas`],
      [ARQUIVO_ESTADO_ADMIN, `/departamentos/${turma.id}/materias`],
      [ARQUIVO_ESTADO_ADMIN, `/departamentos/${turma.id}/atribuicoes?situacao=todas`],
      [ARQUIVO_ESTADO_ADMIN, `/departamentos/${turmaLarga.id}/matriculas?situacao=todas`],
      [ARQUIVO_ESTADO_ADMIN, `/departamentos/${turmaLarga.id}/matriculas?situacao=inativas`],
      [ARQUIVO_ESTADO_ADMIN, `/departamentos/${turmaLarga.id}/materias`],
      [ARQUIVO_ESTADO_ADMIN, `/departamentos/${turmaLarga.id}/atribuicoes?situacao=todas`],
      [ARQUIVO_ESTADO_ADMIN, `/departamentos/${turmaLarga.id}/atribuicoes?situacao=inativas`],
      [ARQUIVO_ESTADO_ADMIN, `/relatorios/ebd?turma=${turmaRelatorios.id}&aba=frequencia`],
      [ARQUIVO_ESTADO_ADMIN, `/relatorios/ebd?turma=${turmaRelatorios.id}&aba=acompanhamento`],
      [ARQUIVO_ESTADO_ADMIN, `/relatorios/ebd?turma=${turmaRelatorios.id}&aba=ranking`],
      [ARQUIVO_ESTADO_ADMIN, `/relatorios/ebd?aba=resumo&data=${dataUltimaAula}`],
      [ARQUIVO_ESTADO_PROFESSOR, "/"],
      [ARQUIVO_ESTADO_PROFESSOR, "/minhas-turmas"],
      [ARQUIVO_ESTADO_ALUNO, `/departamentos/${turmaRelatorios.id}/minha-frequencia`],
    ];
    const largura = 1366;
    for (const [estado, rota] of telas) {
      // Contexto de computador: este projeto emula um celular.
      const contexto = await browser.newContext({
        baseURL,
        ignoreHTTPSErrors: true,
        storageState: estado,
        viewport: { width: largura, height: 900 },
        isMobile: false,
        hasTouch: false,
        deviceScaleFactor: 1,
      });
      const tela = await contexto.newPage();
      try {
        await tela.goto(rota);
        await expect(tela.locator(".pi-spin.pi-spinner")).toHaveCount(0);
        const visiveis = tela.locator(".p-datatable-table-container:visible");
        await expect(visiveis.first(), `${rota} a ${largura} px: tabela visível`).toBeVisible();
        await tela.waitForTimeout(300);
        const tabelas = await tela.evaluate(() =>
          Array.from(document.querySelectorAll<HTMLElement>(".p-datatable-table-container"))
            .filter((el) => el.offsetParent !== null)
            .map((el) => ({
              linhas: el.querySelectorAll("tbody > tr:not(.p-datatable-empty-message)").length,
              sobra: el.scrollWidth - el.clientWidth,
            })),
        );
        expect(tabelas.every((t) => t.linhas > 0), `${rota} a ${largura} px: toda tabela medida com linha`).toBe(true);
        expect(tabelas.filter((t) => t.sobra > 1).map((t) => `${t.sobra}px`), `${rota}: tabela rolando para o lado a ${largura} px`).toEqual([]);
        if (rota.includes("aba=acompanhamento")) {
          await expect(tela.locator(".p-datatable-tbody > tr", { hasText: "Crítico" }).first()).toBeVisible();
        }
      } finally {
        await contexto.close();
      }
    }

    // Testes manuais das telas 4 e 5 (16/12/2026): a matrícula inativada mostra a etiqueta
    // "Inativa" e, abaixo, "Saiu em" com o dia de hoje (campo DataSaida da API).
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto(`/departamentos/${turmaLarga.id}/matriculas?situacao=inativas`);
    const linhaInativada = page.locator("tbody tr", { hasText: `Joana Aparecida dos Santos Albuquerque Ferreira ${id}` });
    await expect(linhaInativada.locator(".aluno-situacao")).toContainText("Inativa");
    const hoje = new Date().toLocaleDateString("pt-BR");
    await expect(linhaInativada.getByTestId("aluno-saida")).toHaveText(`Saiu em ${hoje}`);
  });

  // Formulários (Meus Dados e Igreja) com até 920 px, e Descartar e Salvar da barra fixa
  // dentro dessa largura, perto dos campos (antes Salvar ficava a cerca de 1840 px).
  test("Meus Dados e Igreja a 1920 px: formulário e barra com até 920 px", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    for (const [rota, grade] of [
      ["/meus-dados", ".pagina-meus-dados .grade-endereco"],
      ["/igreja", ".igreja-grade"],
    ]) {
      await page.goto(rota);
      await expect(page.locator(".pi-spin.pi-spinner")).toHaveCount(0);
      const formulario = (await page.locator(grade!).first().boundingBox())!;
      expect(formulario.width, `${rota}: largura do formulário`).toBeLessThanOrEqual(920);
      const salvar = (await page.getByTestId("barra-acoes").getByRole("button", { name: "Salvar" }).boundingBox())!;
      expect(salvar.x + salvar.width - formulario.x, `${rota}: Salvar dentro da largura do formulário`).toBeLessThanOrEqual(921);
    }
  });
});

// Fim do carregamento: nenhum spinner (overlay ou botão) e a primeira linha da tabela
// ou, abaixo de 768 px, o primeiro cartão (Atribuições em cartões desde 13/12/2026).
async function carregado(page: Page) {
  await expect(page.locator(".pi-spin.pi-spinner")).toHaveCount(0);
  await expect(page.locator(".p-datatable-tbody tr, article.cartao-item").first()).toBeVisible();
}
