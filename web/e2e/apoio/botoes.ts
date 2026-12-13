import { expect, type Locator } from "@playwright/test";

// Botões de tipo link (Painel da gestão, Grupo 6a): texto visível, sem o fundo de botão
// preenchido e com a cor do texto diferente da do fundo. O Vitest não aplica o style.css;
// aqui o navegador aplica, e uma regra global que pinte o botão de verde reprova.
export async function botoesLinkLegiveis(escopo: Locator) {
  const botoes = escopo.locator(".p-button-link");
  await expect(botoes.first()).toBeVisible();

  const total = await botoes.count();
  for (let i = 0; i < total; i++) {
    const botao = botoes.nth(i);
    if (!(await botao.isVisible())) continue;

    await expect(botao).toHaveText(/\S/);
    const { fundo, cor, texto } = await botao.evaluate((el) => {
      const estilo = getComputedStyle(el);
      return { fundo: estilo.backgroundColor, cor: estilo.color, texto: el.textContent?.trim() ?? "" };
    });
    expect(fundo, `fundo do botão "${texto}"`).toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
    expect(cor, `cor do texto do botão "${texto}"`).not.toBe(fundo);
  }
}
