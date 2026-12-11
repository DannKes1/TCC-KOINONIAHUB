import { flushPromises, mount } from "@vue/test-utils";
import PrimeVue, { defaultOptions } from "primevue/config";
import Dropdown from "primevue/dropdown";

import { LOCALE_PT_BR } from "./localePrimeVue";

// Quarto grupo: textos do PrimeVue em português. As mensagens de lista vazia e de busca
// sem resultado apareciam em inglês ("No available options", "No results found").
function chaves(objeto: Record<string, unknown>, prefixo = ""): string[] {
  return Object.entries(objeto).flatMap(([chave, valor]) =>
    valor && typeof valor === "object" && !Array.isArray(valor)
      ? chaves(valor as Record<string, unknown>, `${prefixo}${chave}.`)
      : [`${prefixo}${chave}`],
  );
}

describe("LOCALE_PT_BR", () => {
  beforeAll(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false, media: query, onchange: null,
        addListener: vi.fn(), removeListener: vi.fn(),
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("tem todas as chaves do locale padrão do PrimeVue, e as mensagens em português", () => {
    const padrao = defaultOptions.locale as unknown as Record<string, unknown>;
    expect(chaves(LOCALE_PT_BR).sort()).toEqual(chaves(padrao).sort());

    expect(LOCALE_PT_BR.emptyMessage).toBe("Nenhuma opção disponível");
    expect(LOCALE_PT_BR.emptyFilterMessage).toBe("Nenhum resultado encontrado");
    expect(LOCALE_PT_BR.emptySearchMessage).toBe("Nenhum resultado encontrado");
    expect(LOCALE_PT_BR.aria.pageLabel).toBe("Página {page}");
  });

  it("seletor sem opções mostra a mensagem em português", async () => {
    const wrapper = mount(Dropdown, {
      attachTo: document.body,
      props: { options: [], placeholder: "Selecione..." },
      global: { plugins: [[PrimeVue, { locale: LOCALE_PT_BR }]] },
    });

    (wrapper.vm as unknown as { show: () => void }).show();
    await flushPromises();

    expect(document.body.textContent).toContain("Nenhuma opção disponível");
    expect(document.body.textContent).not.toContain("No available options");
    wrapper.unmount();
  });
});
