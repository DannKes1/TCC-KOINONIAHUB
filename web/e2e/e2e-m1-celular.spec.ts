import { expect, test } from "@playwright/test";

import { apiURL } from "./apoio/ambiente";
import { criarAula, login, novoClienteApi } from "./apoio/api";
import { alvoDeToque, evidenciaCelular, semRolagemHorizontal } from "./apoio/celular";
import {
  ARQUIVO_ESTADO_ALUNO,
  ARQUIVO_ESTADO_PROFESSOR,
  lerSemente,
} from "./apoio/semente";

// E2E-M1 — Fluxo do professor e do aluno no celular (Etapa 6.3; RNFs "a interface
// deve ser responsiva"; CSU10, CSU11, CSU07). Roda só no projeto "mobile" (360×640,
// toque). Critério: as telas do fluxo do professor — Login, Painel, Minhas Turmas,
// Aulas da turma, Chamada, Presenças da Aula, Meus Dados — e as do aluno — Painel,
// Minha Frequência — abrem sem rolagem horizontal da página, com o menu no Drawer e
// alvos de toque de pelo menos 40 px; na Chamada, Aluno e Presente ficam visíveis sem
// rolar. Login/Termo com termo pendente estão no E2E-02, que também roda no celular.
// Desde a 6.4-C, `semRolagemHorizontal` roda em MODO ESTRITO (registro do projeto, 6.12): nenhum
// container interno rola para o lado nas telas operacionais — abas Alunos e Matérias
// incluídas, agora em cartões.

test.describe("E2E-M1 celular", () => {
  test("tela de login cabe em 360 px", async ({ page }, testInfo) => {
    await page.goto("/login");
    await expect(page.getByTestId("login-entrar")).toBeVisible();
    await alvoDeToque(await page.getByTestId("login-entrar").boundingBox(), "botão Entrar");
    await semRolagemHorizontal(page, "Login");
    await evidenciaCelular(page, testInfo, "login");
  });

  test.describe("professor", () => {
    test.use({ storageState: ARQUIVO_ESTADO_PROFESSOR });

    test("painel, menu em Drawer, turmas, aulas, chamada, presenças e meus dados", async ({ page }, testInfo) => {
      const semente = lerSemente();
      const { professor, turma, materiaId, alunos } = semente;

      // Painel do professor: barra lateral oculta, botão de menu visível.
      await page.goto("/");
      await expect(page.locator("h2.page-header-titulo")).toHaveText("Meu Painel");
      // Grupo 6b: a largura é medida com o painel carregado (visão rápida e cartões das turmas).
      const visaoRapida = page.getByTestId("painel-professor-visao-rapida");
      await expect(visaoRapida).toBeVisible();
      await expect(page.getByTestId("painel-professor-turma").first()).toBeVisible();
      // Três cartões baixos, como na Visão rápida da gestão: dois na primeira linha, o
      // terceiro na linha toda, e nenhum passa de 100 px de altura.
      const cartoesVisao = visaoRapida.locator(".stat-card");
      await expect(cartoesVisao).toHaveCount(3);
      await expect(visaoRapida).not.toContainText("Total de aulas");
      const caixasVisao = await Promise.all([0, 1, 2].map(async (i) => (await cartoesVisao.nth(i).boundingBox())!));
      for (const [i, caixa] of caixasVisao.entries()) {
        expect(caixa.height, `altura do cartão ${i + 1} da visão rápida`).toBeLessThanOrEqual(100);
      }
      expect(Math.abs(caixasVisao[0]!.y - caixasVisao[1]!.y), "dois cartões na primeira linha").toBeLessThanOrEqual(0.5);
      expect(caixasVisao[2]!.width, "terceiro cartão na linha toda").toBeGreaterThan(caixasVisao[0]!.width * 1.8);
      await expect(page.locator("aside.sidebar-desktop")).toBeHidden();
      // Revisão de usabilidade (13/12/2026), NV3: no celular o cabeçalho mostra só o perfil,
      // sem o e-mail cortado encostado na marca.
      await expect(page.locator(".header-usuario-nome")).toBeHidden();
      await expect(page.locator(".header-usuario-perfil")).toBeVisible();
      const botaoMenu = page.getByTestId("botao-menu");
      await expect(botaoMenu).toBeVisible();
      await alvoDeToque(await botaoMenu.boundingBox(), "botão do menu");
      await semRolagemHorizontal(page, "Painel do professor");
      await evidenciaCelular(page, testInfo, "painel-professor");

      // O Drawer abre com os itens do perfil e fecha ao navegar.
      await botaoMenu.click();
      const drawer = page.getByTestId("menu-drawer");
      await expect(drawer).toBeVisible();
      // Espera a animação de entrada (o Drawer desliza da esquerda).
      await expect.poll(async () => (await drawer.boundingBox())?.x ?? -1).toBe(0);
      const linksDoDrawer = drawer.locator("a.sidebar-link");
      await expect(linksDoDrawer).toContainText(["Painel", "Minhas Turmas", "Meus Dados"]);
      await alvoDeToque(await linksDoDrawer.first().boundingBox(), "item do menu");
      await evidenciaCelular(page, testInfo, "menu-drawer");
      await drawer.locator("a.sidebar-link", { hasText: "Minhas Turmas" }).click();
      await page.waitForURL((url) => url.pathname === "/minhas-turmas");
      await expect(drawer).toBeHidden();

      // Minhas Turmas (cartões, Etapa 6.4) → Abrir turma → Página da Turma (RF20),
      // que abre na aba Aulas.
      const cartaoTurma = page.getByTestId("minhas-turmas-cartao").filter({ hasText: turma.nome });
      await expect(cartaoTurma).toBeVisible();
      await semRolagemHorizontal(page, "Minhas Turmas");
      await evidenciaCelular(page, testInfo, "minhas-turmas");
      const abrirTurma = cartaoTurma.getByTestId("minhas-turmas-abrir");
      await alvoDeToque(await abrirTurma.boundingBox(), "botão Abrir turma");
      await abrirTurma.click();
      await page.waitForURL((url) => url.pathname === `/departamentos/${turma.id}/aulas`);

      // Cabeçalho da turma: nome, contadores, equipe; abas Alunos/Matérias/Aulas
      // (Atribuições só para a gestão).
      await expect(page.locator("h2.page-header-titulo")).toHaveText(turma.nome);
      // Ajuste A2: o link de voltar tem área de toque de 44 px no celular.
      await alvoDeToque(await page.locator(".page-header-voltar").boundingBox(), "link de voltar da turma", 44);
      await expect(page.getByTestId("turma-total-alunos")).toHaveText(String(alunos.length));
      await expect(page.getByTestId("turma-equipe")).toContainText(professor.nome);
      await expect(page.getByTestId("turma-aba-matriculas")).toBeVisible();
      await expect(page.getByTestId("turma-aba-materias")).toBeVisible();
      await expect(page.getByTestId("turma-aba-aulas")).toBeVisible();
      await expect(page.getByTestId("turma-aba-atribuicoes")).toHaveCount(0);
      await alvoDeToque(await page.getByTestId("turma-aba-aulas").boundingBox(), "aba Aulas");

      // Aba Alunos em cartões (6.4-C): um por matrícula, "Responsáveis" como ação
      // principal e o ⋮; nenhum container rola para o lado.
      await page.getByTestId("turma-aba-matriculas").click();
      await page.waitForURL((url) => url.pathname === `/departamentos/${turma.id}/matriculas`);
      const cartoesAlunos = page.getByTestId("aluno-cartao");
      await expect(cartoesAlunos).toHaveCount(alunos.length);
      // Revisão de usabilidade (13/12/2026): etiqueta só na matrícula inativa.
      await expect(cartoesAlunos.first()).not.toContainText("Matrícula ativa");
      const responsaveis = cartoesAlunos.first().getByTestId("aluno-responsaveis");
      await responsaveis.scrollIntoViewIfNeeded();
      await alvoDeToque(await responsaveis.boundingBox(), "botão Responsáveis");
      await expect(cartoesAlunos.first().getByTestId("menu-acoes")).toBeVisible();
      await semRolagemHorizontal(page, "Turma — aba Alunos");
      await evidenciaCelular(page, testInfo, "turma-alunos");

      // Aba Matérias em cartões (6.4-C): "Editar" como ação principal e o ⋮.
      await page.getByTestId("turma-aba-materias").click();
      await page.waitForURL((url) => url.pathname === `/departamentos/${turma.id}/materias`);
      const cartoesMaterias = page.getByTestId("materia-cartao");
      await expect(cartoesMaterias).toHaveCount(1);
      // Sem etiqueta na matéria ativa.
      await expect(cartoesMaterias.first().locator(".cartao-item-chips")).toHaveCount(0);
      const editarMateria = cartoesMaterias.first().getByTestId("materia-editar");
      await alvoDeToque(await editarMateria.boundingBox(), "botão Editar matéria");
      // Decisão do autor de 15/12/2026: "Inativar matéria" é de perigo e fica no ⋮ mesmo
      // sendo a única ação, sem botão vermelho no cartão.
      await expect(cartoesMaterias.first().getByTestId("materia-alternar-ativo")).toHaveCount(0);
      const menuMateria = cartoesMaterias.first().getByTestId("menu-acoes");
      await alvoDeToque(await menuMateria.boundingBox(), "⋮ da matéria");
      await menuMateria.click();
      await expect(page.getByRole("menuitem", { name: "Inativar matéria" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menuitem", { name: "Inativar matéria" })).toHaveCount(0);
      await semRolagemHorizontal(page, "Turma — aba Matérias");
      await evidenciaCelular(page, testInfo, "turma-materias");

      await page.getByTestId("turma-aba-aulas").click();
      await page.waitForURL((url) => url.pathname === `/departamentos/${turma.id}/aulas`);

      // Aula Em aberto criada pela API como o próprio professor (RF31); a tela é o
      // objeto do teste, não o cadastro da aula.
      const api = await novoClienteApi(apiURL);
      let aulaId: number;
      try {
        await login(api, professor.email, professor.senha);
        ({ id: aulaId } = await criarAula(api, {
          materiaId,
          professorId: professor.pessoaId,
          data: new Date(),
          tema: "Aula E2E celular",
        }));
      } finally {
        await api.dispose();
      }

      await page.reload();
      await expect(page.locator("h2.page-header-titulo")).toHaveText(turma.nome);
      await expect(page.getByTestId("turma-total-aulas-abertas")).toHaveText("1");
      // Aba Aulas em cartões: a única aula, com a ação principal nomeada
      // ("Fazer chamada") visível sem rolar e o ⋮ com as secundárias.
      const cartaoAula = page.getByTestId("aula-cartao");
      await expect(cartaoAula).toHaveCount(1);
      await expect(cartaoAula).toContainText("Aula E2E celular");
      const fazerChamada = cartaoAula.getByTestId("aula-chamada");
      await expect(fazerChamada).toHaveText(/Fazer chamada/);
      await fazerChamada.scrollIntoViewIfNeeded();
      await alvoDeToque(await fazerChamada.boundingBox(), "botão Fazer chamada");
      await expect(cartaoAula.getByTestId("menu-acoes")).toBeVisible();
      await semRolagemHorizontal(page, "Aulas da turma");
      await evidenciaCelular(page, testInfo, "aulas-turma");

      // Chamada (CSU10, Etapa 6.4-B): abre pelo cartão da aula; voltar leva à turma;
      // tocar na linha marca a presença; "+ observação" abre o campo com a
      // orientação da RNF 32.5; a barra fixa traz Salvar e Consolidar.
      await fazerChamada.click();
      await page.waitForURL((url) => url.pathname === `/aulas/${aulaId}/chamada`);
      await expect(page.locator(".page-header-voltar")).toContainText(turma.nome);
      await alvoDeToque(await page.locator(".page-header-voltar").boundingBox(), "link de voltar da chamada", 44);
      const lista = page.getByTestId("chamada-lista");
      await expect(lista.getByTestId("chamada-linha")).toHaveCount(alunos.length);
      await expect(page.getByTestId("chamada-contador")).toHaveText(`Presentes: 0 de ${alunos.length}`);

      // 6.4-C (a): aula recém-criada — todos sem registro, destacados desde a carga,
      // com o aviso contando quantos são (RNFs 32.6/33.3).
      await expect(page.getByTestId("chamada-mensagem")).toContainText(`${alunos.length} alunos sem marca`);
      await expect(lista.locator(".linha-chamada-sem-registro")).toHaveCount(alunos.length);

      const primeiraLinha = lista.getByTestId("chamada-linha").first();
      await primeiraLinha.scrollIntoViewIfNeeded();
      await expect(primeiraLinha).toBeInViewport();
      await alvoDeToque(await primeiraLinha.getByTestId("chamada-presente").boundingBox(), "caixa Presente");
      // Toque no nome (não na caixa): a linha inteira é o alvo.
      await primeiraLinha.getByTestId("chamada-nome").click();
      await expect(primeiraLinha.getByTestId("chamada-presente").locator("input")).toBeChecked();
      await expect(page.getByTestId("chamada-contador")).toHaveText(`Presentes: 1 de ${alunos.length}`);

      // Observação só quando pedida, com a orientação da RNF 32.5.
      await expect(page.getByTestId("dica-observacao")).toHaveCount(0);
      const segundaLinha = lista.getByTestId("chamada-linha").nth(1);
      await segundaLinha.getByTestId("chamada-abrir-observacao").click();
      await expect(segundaLinha.getByTestId("dica-observacao")).toContainText("informações de saúde");
      await expect(segundaLinha.getByTestId("dica-observacao")).toContainText("O aluno pode ver esta observação no Painel dele.");
      await segundaLinha.getByTestId("chamada-observacao").fill("chegou após o início");
      // Abrir a observação não alterou a presença da linha.
      await expect(segundaLinha.getByTestId("chamada-presente").locator("input")).not.toBeChecked();

      // Quem o professor tocou (presença ou observação) deixa de ser "sem registro":
      // só o terceiro aluno continua destacado.
      await expect(lista.locator(".linha-chamada-sem-registro")).toHaveCount(alunos.length - 2);
      await expect(page.getByTestId("chamada-mensagem")).toContainText("1 aluno sem marca");

      // Barra fixa: visível sem rolar até o fim, com alvos de 40 px.
      const barra = page.getByTestId("barra-acoes");
      await expect(barra).toBeInViewport();
      const salvar = page.getByTestId("chamada-salvar");
      const consolidar = page.getByTestId("chamada-consolidar");
      await alvoDeToque(await salvar.boundingBox(), "botão Salvar chamada");
      await alvoDeToque(await consolidar.boundingBox(), "botão Consolidar");
      await semRolagemHorizontal(page, "Chamada");
      await evidenciaCelular(page, testInfo, "chamada");

      // 6.4-C (a) — CSU11 passo 2: Consolidar com aluno sem registro nomeia quem será
      // gravado como ausente (lista com rolagem própria, dentro da tela) e oferece
      // "Salvar e consolidar". Aqui o professor cancela e salva primeiro.
      await consolidar.click();
      const confirmacaoNomes = page.locator(".p-confirmdialog");
      await expect(confirmacaoNomes).toContainText("será gravado como ausente");
      const listaNomes = confirmacaoNomes.getByTestId("confirm-lista");
      await expect(listaNomes.locator("li")).toHaveCount(1);
      await expect(listaNomes).toContainText(alunos[2]!.nome);
      const caixaConfirmacao = (await confirmacaoNomes.boundingBox())!;
      expect(caixaConfirmacao.x, "diálogo começa dentro da tela").toBeGreaterThanOrEqual(0);
      expect(caixaConfirmacao.x + caixaConfirmacao.width, "diálogo termina dentro da tela").toBeLessThanOrEqual(361);
      expect(caixaConfirmacao.y, "diálogo não passa do topo").toBeGreaterThanOrEqual(0);
      const botaoSalvarConsolidar = confirmacaoNomes.getByRole("button", { name: "Salvar e consolidar" });
      await expect(botaoSalvarConsolidar).toBeVisible();
      await alvoDeToque(await botaoSalvarConsolidar.boundingBox(), "botão Salvar e consolidar");
      await evidenciaCelular(page, testInfo, "chamada-consolidar-sem-registro");
      await confirmacaoNomes.getByRole("button", { name: "Cancelar" }).click();
      await expect(confirmacaoNomes).toBeHidden();

      // Toque duplo em Salvar (ajuste da corretiva da 6.4-B): dois toques "crus",
      // sem esperar o botão entre eles, como um dedo apressado — uma gravação e um
      // único aviso "Chamada salva". (O segundo toque chegava com a primeira
      // gravação já concluída e gerava o segundo aviso.)
      const caixaSalvar = (await salvar.boundingBox())!;
      const [xSalvar, ySalvar] = [caixaSalvar.x + caixaSalvar.width / 2, caixaSalvar.y + caixaSalvar.height / 2];
      let gravacoes = 0;
      const contarGravacao = (r: { method(): string; url(): string }) => {
        if (r.method() === "POST" && /\/api\/aulas\/\d+\/presencas$/.test(r.url())) gravacoes++;
      };
      page.on("request", contarGravacao);
      await page.touchscreen.tap(xSalvar, ySalvar);
      await page.touchscreen.tap(xSalvar, ySalvar);
      await expect(page.getByText("Chamada salva com sucesso.")).toBeVisible();
      await page.waitForTimeout(700); // janela de espera do botão + tempo de um segundo aviso aparecer
      page.off("request", contarGravacao);
      expect(gravacoes, "toque duplo em Salvar deve gravar uma vez").toBe(1);
      await expect(page.getByText("Chamada salva com sucesso.")).toHaveCount(1);
      await expect(salvar).toBeEnabled();

      // Consolidar com alteração pendente (decisão 3): marca mais um aluno sem salvar;
      // a confirmação avisa que vai salvar e consolidar; depois a aula fica fechada,
      // a barra some e a lista fica somente leitura (CSU11).
      // Toque no meio da linha (fora do nome e da caixa): a linha inteira é o alvo.
      await lista.getByTestId("chamada-linha").nth(2).click();
      await expect(page.getByTestId("chamada-contador")).toHaveText(`Presentes: 2 de ${alunos.length}`);

      // 6.4-C (b): com alteração não salva, voltar para a turma pede confirmação;
      // "Continuar na chamada" mantém a tela e a marcação.
      await page.locator(".page-header-voltar").click();
      const confirmacaoSair = page.locator(".p-confirmdialog");
      await expect(confirmacaoSair).toContainText("alterações não salvas");
      await confirmacaoSair.getByRole("button", { name: "Continuar na chamada" }).click();
      await expect(confirmacaoSair).toBeHidden();
      expect(new URL(page.url()).pathname).toBe(`/aulas/${aulaId}/chamada`);
      await expect(page.getByTestId("chamada-contador")).toHaveText(`Presentes: 2 de ${alunos.length}`);

      await consolidar.click();
      const confirmacao = page.locator(".p-confirmdialog");
      await expect(confirmacao).toContainText("A chamada será salva e consolidada");
      await confirmacao.getByRole("button", { name: "Salvar e consolidar" }).click();
      await expect(page.getByText("Aula consolidada com sucesso.")).toBeVisible();
      await expect(page.getByTestId("tag-situacao").first()).toHaveText("Consolidada");
      await expect(barra).toHaveCount(0);
      await expect(page.getByTestId("chamada-mensagem")).toContainText("A chamada não pode ser alterada");
      // Revisão de usabilidade (13/12/2026): na aula fechada, etiqueta no lugar da caixa.
      await expect(primeiraLinha.getByTestId("chamada-presente")).toHaveCount(0);
      await expect(primeiraLinha.getByTestId("chamada-situacao")).toBeVisible();
      await evidenciaCelular(page, testInfo, "chamada-consolidada");

      // Presenças da Aula (cartões): três registros, a observação salva e o voltar
      // para a turma.
      await page.goto(`/aulas/${aulaId}/presencas`);
      await expect(page.locator("h2.page-header-titulo")).toContainText("Presenças");
      await expect(page.locator(".page-header-voltar")).toContainText(turma.nome);
      await alvoDeToque(await page.locator(".page-header-voltar").boundingBox(), "link de voltar das presenças", 44);
      // Ajuste A3: o quarto indicador, Visitantes, cabe na grade a 360 px.
      await expect(page.getByTestId("presencas-visitantes")).toContainText("Visitantes");
      const cartoes = page.getByTestId("presenca-cartao");
      await expect(cartoes).toHaveCount(alunos.length);
      await expect(cartoes.filter({ hasText: "Presente" })).toHaveCount(2);
      await expect(cartoes.filter({ hasText: "chegou após o início" })).toHaveCount(1);
      await semRolagemHorizontal(page, "Presenças da Aula");
      await evidenciaCelular(page, testInfo, "presencas-aula");

      // Ajuste A4: de volta à aba Aulas, a aula consolidada mostra "Ver presenças"
      // como botão principal, sem passar da tela a 360 px.
      await page.goto(`/departamentos/${turma.id}/aulas`);
      const consolidada = page
        .getByTestId("aula-cartao")
        .filter({ has: page.getByTestId("aula-chamada").filter({ hasText: "Ver presenças" }) });
      await expect(consolidada.first()).toBeVisible();
      await alvoDeToque(await consolidada.first().getByTestId("aula-chamada").boundingBox(), "botão Ver presenças");
      await semRolagemHorizontal(page, "Aulas da turma com aula consolidada");
      await evidenciaCelular(page, testInfo, "aulas-turma-consolidada");

      // Meus Dados.
      await page.goto("/meus-dados");
      await expect(page.getByTestId("meus-dados-termo")).toBeVisible();
      await semRolagemHorizontal(page, "Meus Dados");
      await evidenciaCelular(page, testInfo, "meus-dados");
    });
  });

  test.describe("aluno", () => {
    test.use({ storageState: ARQUIVO_ESTADO_ALUNO });

    test("painel do aluno e Minha Frequência", async ({ page }, testInfo) => {
      const { turma } = lerSemente();

      await page.goto("/");
      // Grupo 6c: a largura é medida com o painel carregado (cartão da turma do aluno).
      const cartaoDoPainel = page.getByTestId("painel-aluno-turma").filter({ hasText: turma.nome });
      await expect(cartaoDoPainel).toBeVisible();
      await expect(page.getByTestId("painel-aluno-ajuda")).toBeVisible();
      await semRolagemHorizontal(page, "Painel do aluno");
      await evidenciaCelular(page, testInfo, "painel-aluno");

      // O percentual do cartão é o da Minha frequência (RF6), ou o traço sem aula fechada.
      const percentualDoPainel = (await cartaoDoPainel.getByTestId("painel-aluno-percentual").innerText()).trim();
      if (percentualDoPainel === "—") {
        await expect(cartaoDoPainel.getByTestId("painel-aluno-frequencia")).toContainText("Ainda não há aulas suas");
      }

      // Ajuste D1: aberta pelo Painel, Minha frequência volta para o Painel.
      const botaoMinhaFrequencia = cartaoDoPainel.getByTestId("painel-aluno-turma-acao");
      await alvoDeToque(await botaoMinhaFrequencia.boundingBox(), "botão Minha frequência do Painel");
      await botaoMinhaFrequencia.click();
      await page.waitForURL(
        (url) => url.pathname === `/departamentos/${turma.id}/minha-frequencia`,
      );
      await expect(
        page.locator(".card-indicador").filter({ hasText: "Frequência" }),
        "percentual igual ao do Painel",
      ).toContainText(percentualDoPainel);
      // Ajuste D3: o subtítulo diz de que turma é a frequência.
      await expect(page.locator(".page-header-subtitulo")).toHaveText(turma.nome);
      // Ajustes D3 e D5: subtítulo com 15 px; período com 14 px, na cor do texto comum.
      const estiloDe = (seletor: string) =>
        page.locator(seletor).evaluate((el) => {
          const estilo = getComputedStyle(el);
          return { tamanho: estilo.fontSize, cor: estilo.color };
        });
      expect((await estiloDe(".page-header-subtitulo")).tamanho).toBe("15px");
      const corDoTexto = await page.locator("body").evaluate((el) => getComputedStyle(el).color);
      expect(await estiloDe('[data-testid="minha-frequencia-periodo"]')).toEqual({
        tamanho: "14px",
        cor: corDoTexto,
      });
      await expect(page.locator(".page-header-voltar")).toContainText("Painel");
      await page.locator(".page-header-voltar").click();
      await page.waitForURL((url) => url.pathname === "/");

      await page.goto("/minhas-turmas");
      const cartaoTurma = page.getByTestId("minhas-turmas-cartao").filter({ hasText: turma.nome });
      await expect(cartaoTurma).toBeVisible();
      // Aluno: a ação principal do cartão é Minha frequência (não há "Abrir turma").
      await expect(cartaoTurma.getByTestId("minhas-turmas-abrir")).toHaveCount(0);
      const minhaFrequencia = cartaoTurma.getByTestId("minhas-turmas-frequencia");
      await alvoDeToque(await minhaFrequencia.boundingBox(), "botão Minha frequência");
      await minhaFrequencia.click();
      await page.waitForURL(
        (url) => url.pathname === `/departamentos/${turma.id}/minha-frequencia`,
      );
      await expect(page.getByTestId("minha-frequencia-periodo")).toBeVisible();
      await expect(page.locator(".page-header-voltar")).toContainText("Minhas Turmas");
      await alvoDeToque(await page.locator(".page-header-voltar").boundingBox(), "link de voltar de Minha Frequência", 44);
      await semRolagemHorizontal(page, "Minha Frequência");
      await evidenciaCelular(page, testInfo, "minha-frequencia");

      // Grupo 6c, ajuste dos testes manuais: a partir de 1024 px, duas colunas (última aula e
      // turmas à esquerda, aulas perdidas à direita) e o rodapé embaixo, na largura toda; a
      // 1023 px, uma coluna. A coluna lateral existe porque o teste do professor, que roda
      // antes neste arquivo (workers: 1), fecha uma aula com o aluno presente.
      const caixa = async (testId: string) => (await page.getByTestId(testId).boundingBox())!;
      // 1024 px é o limite; a 1600 px caberiam dois cartões lado a lado na coluna da esquerda.
      for (const largura of [1024, 1600]) {
        await page.setViewportSize({ width: largura, height: 900 });
        await page.goto("/");
        await expect(page.getByTestId("painel-aluno-turma").first()).toBeVisible();
        await expect(page.getByTestId("painel-aluno-coluna-lateral")).toBeVisible();
        const principal = await caixa("painel-aluno-coluna-principal");
        const lateral = await caixa("painel-aluno-coluna-lateral");
        const ajuda = await caixa("painel-aluno-ajuda");
        expect(lateral.x, `aulas perdidas à direita a ${largura} px`).toBeGreaterThanOrEqual(principal.x + principal.width);
        expect(Math.abs(lateral.y - principal.y), "as duas colunas começam na mesma altura").toBeLessThanOrEqual(1);
        expect(principal.width, "coluna da esquerda mais larga").toBeGreaterThan(lateral.width);
        expect(ajuda.y, "rodapé abaixo das colunas").toBeGreaterThanOrEqual(
          Math.max(principal.y + principal.height, lateral.y + lateral.height),
        );
        expect(ajuda.width, "rodapé na largura toda").toBeGreaterThan(principal.width + lateral.width);
        // Cartões empilhados, na largura da lista de turmas da coluna.
        const lista = (await page.getByTestId("painel-aluno-turmas").locator(".painel-aluno-turmas").boundingBox())!;
        const primeiroCartao = (await page.getByTestId("painel-aluno-turma").first().boundingBox())!;
        expect(Math.abs(primeiroCartao.width - lista.width), `cartão na largura da coluna a ${largura} px`).toBeLessThanOrEqual(1);
        await semRolagemHorizontal(page, `Painel do aluno a ${largura} px`);
        await page.screenshot({ path: `test-results/evidencias/RF3-painel-aluno-${largura}.png`, fullPage: true });
      }

      // A 1023 px: uma coluna, as aulas perdidas abaixo das turmas, com a mesma margem esquerda.
      await page.setViewportSize({ width: 1023, height: 800 });
      await expect
        .poll(
          async () => {
            const p = await caixa("painel-aluno-coluna-principal");
            const l = await caixa("painel-aluno-coluna-lateral");
            return l.y >= p.y + p.height && Math.abs(l.x - p.x) <= 1;
          },
          { message: "uma coluna a 1023 px" },
        )
        .toBe(true);
    });
  });
});
