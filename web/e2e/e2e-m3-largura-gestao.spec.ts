import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { apiURL, baseURL } from "./apoio/ambiente";
import { criarDepartamento, criarMateria, criarPessoa, criarUsuario, login, novoClienteApi } from "./apoio/api";
import { botoesLinkLegiveis } from "./apoio/botoes";
import { semRolagemHorizontal } from "./apoio/celular";
import { ARQUIVO_ESTADO_ADMIN, emailE2E, lerSemente } from "./apoio/semente";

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

  // Testes manuais de 14 e 15/12/2026: a partir de 1366 px nenhuma tabela rola para o lado (na
  // aba Aulas, a coluna de ações escondia "Reabrir aula"; na aba Alunos com "Todas as
  // matrículas", a matrícula inativa trazia a coluna "Situação da matrícula" e um botão a mais). Os filtros que
  // acrescentam coluna ou ação entram com dados que os ativam, criados aqui pela API, com nomes
  // longos: matrícula inativada (coluna "Situação da matrícula"), atribuição encerrada, matéria inativa (botão
  // Ativar matéria), pessoa inativa (coluna Inativada em) e conta inativa. Mais a aula
  // Consolidada do Admin, da semente.
  test("tabelas a 1366 px sem rolagem lateral", async ({ page }) => {
    const { turma, turmaReabertura, admin, professor, id } = lerSemente();
    const nomeLongo = (quem: string) => `${quem} Aparecida dos Santos Albuquerque Ferreira ${id}`;
    const api = await novoClienteApi(apiURL);
    let turmaLarga: { id: number };
    try {
      await login(api, admin.email, admin.senha);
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
    } finally {
      await api.dispose();
    }

    await page.setViewportSize({ width: 1366, height: 900 });
    for (const rota of [
      "/",
      "/pessoas?situacao=todas",
      "/pessoas?situacao=inativas",
      "/usuarios?situacao=todos",
      "/usuarios?situacao=inativos",
      "/departamentos?situacao=todas",
      "/minhas-turmas?situacao=todas",
      `/departamentos/${turmaReabertura.id}/aulas`,
      `/departamentos/${turma.id}/aulas`,
      `/departamentos/${turma.id}/matriculas?situacao=todas`,
      `/departamentos/${turma.id}/materias`,
      `/departamentos/${turma.id}/atribuicoes?situacao=todas`,
      `/departamentos/${turmaLarga.id}/matriculas?situacao=todas`,
      `/departamentos/${turmaLarga.id}/matriculas?situacao=inativas`,
      `/departamentos/${turmaLarga.id}/materias`,
      `/departamentos/${turmaLarga.id}/atribuicoes?situacao=todas`,
      `/departamentos/${turmaLarga.id}/atribuicoes?situacao=inativas`,
      `/relatorios/ebd?departamentoId=${turmaReabertura.id}`,
    ]) {
      await page.goto(rota);
      await expect(page.locator(".pi-spin.pi-spinner")).toHaveCount(0);
      await page.waitForTimeout(300);
      const rolando = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>(".p-datatable-table-container"))
          .filter((el) => el.offsetParent !== null && el.scrollWidth > el.clientWidth + 1)
          .map((el) => `${el.scrollWidth}px em ${el.clientWidth}px`),
      );
      expect(rolando, `${rota}: tabela rolando para o lado a 1366 px`).toEqual([]);
    }

    // Testes manuais das telas 4 e 5 (16/12/2026): a matrícula inativada mostra a etiqueta
    // "Inativa" e, abaixo, "Saiu em" com o dia de hoje (campo DataSaida da API).
    await page.goto(`/departamentos/${turmaLarga.id}/matriculas?situacao=inativas`);
    const linhaInativada = page.locator("tbody tr", { hasText: nomeLongo("Joana") });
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
