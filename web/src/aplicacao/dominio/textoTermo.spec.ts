import { dividirTextoTermo } from "./textoTermo";

// Testes manuais das telas 8 a 11 (16/12/2026): a consulta do Termo mostra parágrafos e a lista
// numerada com recuo, sem mudar o texto que o aceite protege pelo hash.
const TEXTO = [
  "TERMO DE USO E SIGILO DO KOINONIAHUB",
  "",
  "O KoinoniaHub é um sistema utilizado para apoiar a gestão da EBD.",
  "",
  "Ao aceitar este Termo, o usuário se compromete a:",
  "",
  "1. utilizar as informações somente para a EBD;",
  "2. acessar somente o necessário;",
  "10. preservar o sigilo.",
  "",
  "Ao marcar a opção de aceite, o usuário declara que leu.",
].join("\n");

function linhas(texto: string) {
  return dividirTextoTermo(texto).flatMap((b) => b.linhas.map((l) => l.texto));
}

describe("dividirTextoTermo", () => {
  it("separa os blocos pela linha em branco e marca a lista numerada do próprio texto", () => {
    const blocos = dividirTextoTermo(TEXTO);
    expect(blocos.map((b) => b.linhas.length)).toEqual([1, 1, 1, 3, 1]);
    expect(blocos.map((b) => b.lista)).toEqual([false, false, false, true, false]);
    expect(blocos[3]!.linhas.map((l) => l.numero)).toEqual(["1. ", "2. ", "10. "]);
    for (const linha of blocos.flatMap((b) => b.linhas)) {
      expect(linha.numero + linha.resto).toBe(linha.texto);
    }
  });

  it("nenhum caractere muda: só as quebras de linha viram espaço na tela", () => {
    expect(linhas(TEXTO).join("")).toBe(TEXTO.replace(/\n/g, ""));
    expect(linhas(TEXTO)).toEqual(TEXTO.split("\n").filter((l) => l !== ""));
  });

  it("aceita o texto com quebras de linha do Windows (CRLF) sem deixar o \\r nas linhas", () => {
    const crlf = TEXTO.replace(/\n/g, "\r\n");
    expect(linhas(crlf)).toEqual(linhas(TEXTO));
    expect(linhas(crlf).join("")).toBe(crlf.replace(/\r\n/g, ""));
  });

  it("só vira item a linha que começa por número, ponto e espaço; texto vazio não gera blocos", () => {
    const blocos = dividirTextoTermo("A Lei nº 13.709/2018 se aplica.\n3.sem espaço depois do ponto\n3. com espaço");
    expect(blocos[0]!.linhas.map((l) => l.item)).toEqual([false, false, true]);
    expect(blocos[0]!.lista).toBe(false);
    expect(dividirTextoTermo("")).toEqual([]);
  });
});
