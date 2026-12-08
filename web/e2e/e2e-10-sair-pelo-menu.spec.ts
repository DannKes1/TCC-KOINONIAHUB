import { expect, test } from "@playwright/test";

import { ARQUIVO_ESTADO_PROFESSOR } from "./apoio/semente";

// E2E-10 — Realizar Logout (CSU03; RF2). Desktop. Sair no menu lateral leva à tela de
// login; a API responde com o cookie da sessão expirado, o navegador o descarta e a
// requisição seguinte à API recebe 401. O endereço digitado depois volta ao login.
// A sessão vem do storageState do Professor: sair aqui não afeta os outros cenários,
// que criam o próprio contexto a partir do arquivo.

test.use({ storageState: ARQUIVO_ESTADO_PROFESSOR });

test("E2E-10 sair pelo menu: volta ao login, cookie descartado e a API passa a responder 401", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h2.page-header-titulo")).toHaveText("Meu Painel");
  // Com a sessão aberta, o navegador envia o cookie e a API responde.
  expect((await page.request.get("/api/meus-dados")).status()).toBe(200);

  // O menu limpa a sessão local e vai ao login sem esperar a API; o cookie só some quando
  // chega a resposta do encerramento de sessão, que é o que se espera aqui.
  const respostaLogout = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/auth/logout");
  await page.locator("aside.sidebar-desktop").getByRole("button", { name: "Sair" }).click();
  expect((await respostaLogout).status()).toBe(204);
  await page.waitForURL((url) => url.pathname === "/login");

  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === "kh_token"), "cookie da sessão descartado").toBeUndefined();
  expect((await page.request.get("/api/meus-dados")).status()).toBe(401);

  // A tela autenticada digitada à mão não abre mais.
  await page.goto("/minhas-turmas");
  await page.waitForURL((url) => url.pathname === "/login");
});
