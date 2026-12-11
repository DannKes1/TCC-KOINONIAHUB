import { watch, type Ref } from "vue";
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw } from "vue-router";

// Estado das telas na URL (route.query): filtros, aba, turma e período ficam no endereço,
// então voltar para a tela (link de voltar ou botão do navegador) ou recarregar a página
// restaura o que estava escolhido.
//
// - Ao abrir a tela, cada campo lê o seu parâmetro; ausente ou inválido, vale o padrão da
//   tela, e o parâmetro inválido sai do endereço.
// - Cada mudança grava o endereço com router.replace (sem criar entrada no histórico). O
//   valor padrão não vai para o endereço.
// - O texto dos campos de busca nunca vai para o endereço: pode conter nome de pessoa.
// - Mudança no endereço com a tela aberta (por exemplo, o menu leva à mesma tela sem
//   parâmetros) volta os campos ao que o endereço diz.

export type CampoNaUrl<T> = {
  estado: Ref<T>;
  padrao: T;
  /** Valor lido do texto do parâmetro; undefined quando o texto é inválido. */
  ler: (texto: string) => T | undefined;
  /** Texto do parâmetro; o do padrão não vai para o endereço. */
  escrever: (valor: T) => string;
};

// Cada campo tem o seu tipo; o conjunto só precisa das operações comuns.
type Campos = Record<string, CampoNaUrl<any>>;

function primeiroTexto(valor: LocationQuery[string] | undefined): string | null {
  const texto = Array.isArray(valor) ? valor[0] : valor;
  return typeof texto === "string" ? texto : null;
}

export function usarFiltrosNaUrl(campos: Campos) {
  const route = useRoute();
  const router = useRouter();
  const caminho = route.path;

  function lerDoEndereco(query: LocationQuery) {
    for (const [chave, campo] of Object.entries(campos)) {
      const texto = primeiroTexto(query[chave]);
      const lido = texto === null ? undefined : campo.ler(texto);
      const valor = lido === undefined ? campo.padrao : lido;
      if (campo.escrever(valor) !== campo.escrever(campo.estado.value)) {
        campo.estado.value = valor;
      }
    }
  }

  function queryDosCampos(): LocationQueryRaw {
    const query: LocationQueryRaw = { ...route.query };
    for (const [chave, campo] of Object.entries(campos)) {
      const texto = campo.escrever(campo.estado.value);
      if (texto === campo.escrever(campo.padrao) || texto === "") delete query[chave];
      else query[chave] = texto;
    }
    return query;
  }

  function mesmaQuery(a: LocationQueryRaw, b: LocationQuery) {
    const chaves = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const chave of chaves) {
      if (String(a[chave] ?? "") !== String(primeiroTexto(b[chave]) ?? "")) return false;
    }
    return true;
  }

  function gravar() {
    // A tela está saindo (outra rota): o endereço já não é dela.
    if (route.path !== caminho) return;
    const query = queryDosCampos();
    if (mesmaQuery(query, route.query)) return;
    void router.replace({ path: route.path, query, hash: route.hash });
  }

  lerDoEndereco(route.query);
  gravar();

  watch(
    () => route.query,
    (query) => {
      if (route.path === caminho) lerDoEndereco(query);
    },
  );

  watch(
    () => Object.values(campos).map((c) => c.escrever(c.estado.value)),
    gravar,
  );

  return { gravar };
}

// ── Campos prontos ──

/** Opções fechadas: cada texto do endereço corresponde a um valor (null incluído). */
export function campoOpcao<T>(estado: Ref<T>, opcoes: Record<string, T>, padrao: T): CampoNaUrl<T> {
  const textos = Object.keys(opcoes);
  return {
    estado,
    padrao,
    ler: (texto) => (Object.prototype.hasOwnProperty.call(opcoes, texto) ? opcoes[texto] : undefined),
    escrever: (valor) => textos.find((t) => opcoes[t] === valor) ?? "",
  };
}

/** Número inteiro entre min e max; null (sem valor) só quando o padrão é null. */
export function campoInteiro<T extends number | null>(
  estado: Ref<T>,
  padrao: T,
  min: number,
  max: number,
): CampoNaUrl<T> {
  return {
    estado,
    padrao,
    ler: (texto) => {
      if (!/^\d+$/.test(texto)) return undefined;
      const n = Number(texto);
      return n >= min && n <= max ? (n as T) : undefined;
    },
    escrever: (valor) => (valor === null || valor === undefined ? "" : String(valor)),
  };
}

/** Número entre min e max, com casas decimais (ponto como separador no endereço). */
export function campoDecimal(estado: Ref<number>, padrao: number, min: number, max: number): CampoNaUrl<number> {
  return {
    estado,
    padrao,
    ler: (texto) => {
      if (!/^\d+(\.\d+)?$/.test(texto)) return undefined;
      const n = Number(texto);
      return n >= min && n <= max ? n : undefined;
    },
    escrever: (valor) => (valor === null || valor === undefined || Number.isNaN(valor) ? "" : String(valor)),
  };
}

function textoDaData(data: Date | null): string {
  if (!data || Number.isNaN(data.getTime())) return "";
  const mm = String(data.getMonth() + 1).padStart(2, "0");
  const dd = String(data.getDate()).padStart(2, "0");
  return `${data.getFullYear()}-${mm}-${dd}`;
}

/** Dia do calendário do navegador, como aaaa-mm-dd. */
export function campoData(estado: Ref<Date | null>, padrao: Date | null): CampoNaUrl<Date | null> {
  return {
    estado,
    padrao,
    ler: (texto) => {
      const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
      if (!partes) return undefined;
      const [ano, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
      const data = new Date(ano, mes - 1, dia);
      const confere = data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia;
      return confere ? data : undefined;
    },
    escrever: textoDaData,
  };
}
