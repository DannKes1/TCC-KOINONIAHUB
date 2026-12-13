import { nextTick, ref } from "vue";

import { usarMostrarMais } from "./usarMostrarMais";

// O rótulo do botão é o mesmo nas seis telas com "Mostrar mais" (Painéis, histórico de
// presenças, aulas, matérias e alunos da turma): singular com 1 restante.
describe("usarMostrarMais", () => {
  it("mostra o primeiro bloco e o rótulo no plural", () => {
    const { visiveis, restantes, rotulo } = usarMostrarMais(ref([1, 2, 3, 4, 5, 6, 7]), 5);

    expect(visiveis.value).toEqual([1, 2, 3, 4, 5]);
    expect(restantes.value).toBe(2);
    expect(rotulo.value).toBe("Mostrar mais (2 restantes)");
  });

  it("com 1 restante, o rótulo fica no singular", () => {
    const { restantes, rotulo } = usarMostrarMais(ref([1, 2, 3, 4, 5, 6]), 5);

    expect(restantes.value).toBe(1);
    expect(rotulo.value).toBe("Mostrar mais (1 restante)");
  });

  it("Mostrar mais avança um bloco e, quando a lista muda, volta ao primeiro", async () => {
    const lista = ref(Array.from({ length: 12 }, (_, i) => i));
    const { visiveis, restantes, rotulo, mostrarMais } = usarMostrarMais(lista, 5);

    mostrarMais();
    expect(visiveis.value).toHaveLength(10);
    expect(rotulo.value).toBe("Mostrar mais (2 restantes)");
    mostrarMais();
    expect(restantes.value).toBe(0);

    lista.value = Array.from({ length: 6 }, (_, i) => i);
    await nextTick();
    expect(visiveis.value).toHaveLength(5);
    expect(rotulo.value).toBe("Mostrar mais (1 restante)");
  });
});
