import { nextTick, reactive, ref } from "vue";

import { usarFormularioDialogo } from "./usarFormularioDialogo";

const rejeicao = (data: unknown) => ({ response: { status: 400, data } });

// Corretiva G5: o composable que concentra o padrão de erro dos diálogos (G3/G4).
describe("usarFormularioDialogo", () => {
  it("400 com mensagem vai para o aviso; o erro local tem prioridade no campo", async () => {
    const f = usarFormularioDialogo();
    const aviso = f.aviso(["Nome"]);

    await f.executar(async () => {
      throw rejeicao({ mensagem: "Regra." });
    }, "Padrão.");
    expect(aviso.value).toBe("Regra.");
    expect(f.erroDoCampo("Nome")).toBe("");

    f.errosLocais.Nome = "Informe o nome.";
    expect(f.erroDoCampo("Nome")).toBe("Informe o nome.");
    expect(f.semErrosLocais()).toBe(false);
  });

  it("400 por campo fica junto ao campo (Pascal ou camel) e o aviso fica vazio", async () => {
    const f = usarFormularioDialogo();
    const aviso = f.aviso(["Email", "CEP"]);

    await f.executar(async () => {
      throw rejeicao({ errors: { email: ["Informe um e-mail válido."], CEP: ["Formato."] } });
    }, "Padrão.");

    expect(f.erroDoCampo("Email")).toBe("Informe um e-mail válido.");
    expect(f.erroDoCampo("CEP", "cep")).toBe("Formato.");
    expect(aviso.value).toBe("");
  });

  it("limpa ao alterar o formulário e ao fechar todos os diálogos da instância", async () => {
    const f = usarFormularioDialogo();
    const aviso = f.aviso([]);
    const criacao = ref(true);
    const edicao = ref(false);
    const formulario = reactive({ nome: "" });
    f.limparAoFechar(criacao, edicao);
    f.limparAoAlterar(formulario);

    const falhar = () =>
      f.executar(async () => {
        throw rejeicao({ mensagem: "Regra." });
      }, "Padrão.");

    await falhar();
    f.errosLocais.Nome = "Informe o nome.";
    formulario.nome = "Ana";
    await nextTick();
    expect(aviso.value).toBe("");
    expect(f.semErrosLocais()).toBe(true);

    await falhar();
    edicao.value = true;
    criacao.value = false;
    await nextTick();
    expect(aviso.value).toBe("Regra.");

    edicao.value = false;
    await nextTick();
    expect(aviso.value).toBe("");
  });
});

// Revisão de usabilidade (13/12/2026), R2-DG3: quando aparece erro de campo num diálogo, o
// primeiro campo com erro recebe o foco.
describe("usarFormularioDialogo — foco no campo com erro", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("erro local: o foco vai para o campo do primeiro FieldError do diálogo", async () => {
    document.body.innerHTML = `
      <div class="p-dialog">
        <div><input id="nome" /></div>
        <div><input id="cep" /><small class="erro-campo">CEP inválido.</small></div>
      </div>`;
    const f = usarFormularioDialogo();

    f.errosLocais.CEP = "CEP inválido.";
    await nextTick();
    await nextTick();
    expect(document.activeElement?.id).toBe("cep");
  });

  it("fora de diálogo (formulário de página) o foco não muda", async () => {
    document.body.innerHTML = `<div><input id="cep" /><small class="erro-campo">CEP inválido.</small></div>`;
    const f = usarFormularioDialogo();

    f.errosLocais.CEP = "CEP inválido.";
    await nextTick();
    await nextTick();
    expect(document.activeElement).toBe(document.body);
  });
});
