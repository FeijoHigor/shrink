/**
 * Cliente tipado da API do shrink (03 §2) para o app.
 *
 * Só usa `fetch`, `Response` e `JSON`: roda no Expo/React Native, no navegador e no Node,
 * sem importar nada de Node. Os tipos de entrada e saída saem dos schemas Zod deste pacote.
 * As respostas de sucesso não são validadas em runtime (um campo novo no backend não pode
 * quebrar um app antigo). Os erros chegam como `FalhaApi`.
 */
import type { z } from "zod";
import type {
  CodigoPareamento,
  Configuracoes,
  criarTarefa,
  Dispositivo,
  editarDispositivo,
  editarProvedor,
  editarTarefa,
  localConfig,
  Provedor,
  RespostaTokens,
  Tarefa,
  Usuario,
  verificarCodigoLogin,
} from "./api.ts";
import { erroApi, type CodigoErro } from "./comum.ts";
import type { usageSnapshot } from "./usage.ts";

type Entrada<T extends z.ZodType> = z.input<T>;
/** `fetch` mínimo que o cliente precisa. Nos testes, `(u, i) => app.request(u, i)`. */
export type FetchLike = (url: string, init: RequestInit) => Response | Promise<Response>;

export interface OpcoesCliente {
  /** Base da API, com o `/v1`: `https://api.exemplo.com/v1`. */
  baseUrl: string;
  /** Lido a cada requisição. Devolva o access token atual, ou null se não houver sessão. */
  accessToken?: () => string | null | undefined;
  /**
   * Chamado sozinho quando uma rota autenticada responde 401 `TOKEN_INVALIDO`. Deve renovar
   * (normalmente com `cliente.auth.renovar(refreshToken)`), guardar os tokens novos de modo
   * que `accessToken()` passe a devolver o novo, e devolver o access token novo. Devolva null
   * se não houver sessão para renovar: o cliente então repassa o 401 original.
   * Se ele lançar (rede, REFRESH_INVALIDO), o erro chega a quem fez a chamada.
   * Várias chamadas que recebem 401 ao mesmo tempo esperam uma única renovação.
   */
  renovar?: () => Promise<string | null | undefined>;
  /** Padrão: o `fetch` global. */
  fetch?: FetchLike;
}

/** Erro de uma chamada: `{erro:{codigo,mensagem}}` do backend, ou `REDE`/`ERRO_HTTP`. */
export class FalhaApi extends Error {
  override readonly name = "FalhaApi";
  constructor(
    /** Status HTTP; 0 quando nem chegou resposta. */
    readonly status: number,
    readonly codigo: CodigoErro | "REDE" | "ERRO_HTTP" | (string & {}),
    mensagem: string,
  ) {
    super(mensagem);
  }
  get mensagem(): string {
    return this.message;
  }
}

type Metodo = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
interface Pedido {
  corpo?: unknown;
  /** false nas rotas `/auth/*`: sem Bearer e sem renovação automática. */
  auth?: boolean;
}

async function lerFalha(r: Response): Promise<FalhaApi> {
  let corpo: unknown = null;
  try {
    corpo = await r.json();
  } catch {
    // HTML de proxy, corpo vazio etc.
  }
  const p = erroApi.safeParse(corpo);
  if (p.success) return new FalhaApi(r.status, p.data.erro.codigo, p.data.erro.mensagem);
  return new FalhaApi(r.status, "ERRO_HTTP", `HTTP ${r.status}`);
}

const seg = encodeURIComponent;

export function criarCliente(opcoes: OpcoesCliente) {
  const base = opcoes.baseUrl.replace(/\/+$/, "");
  const fetchar: FetchLike = opcoes.fetch ?? ((u, i) => globalThis.fetch(u, i));
  let renovando: Promise<string | null> | null = null;

  /** Uma única renovação em voo; quem chega durante ela espera a mesma promessa. */
  const renovarUmaVez = (): Promise<string | null> => {
    if (!renovando) {
      const renovar = opcoes.renovar!;
      renovando = (async () => (await renovar()) ?? null)().finally(() => {
        renovando = null;
      });
    }
    return renovando;
  };

  async function enviar(metodo: Metodo, caminho: string, corpoJson: string | undefined, token: string | null) {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (corpoJson !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      return await fetchar(base + caminho, { method: metodo, headers, body: corpoJson });
    } catch (e) {
      throw new FalhaApi(0, "REDE", (e as Error)?.message || "Sem conexão");
    }
  }

  async function chamar<T>(metodo: Metodo, caminho: string, pedido: Pedido = {}): Promise<T> {
    const auth = pedido.auth ?? true;
    const corpoJson = pedido.corpo === undefined ? undefined : JSON.stringify(pedido.corpo);
    const tokenUsado = auth ? (opcoes.accessToken?.() ?? null) : null;
    let r = await enviar(metodo, caminho, corpoJson, tokenUsado);

    if (r.status === 401 && auth && opcoes.renovar) {
      const falha = await lerFalha(r);
      if (falha.codigo !== "TOKEN_INVALIDO") throw falha;
      let novo: string | null;
      if (renovando) novo = await renovando;
      else {
        // Outra chamada pode ter renovado entre o envio e este 401: usa o token dela.
        const atual = opcoes.accessToken?.() ?? null;
        novo = atual && atual !== tokenUsado ? atual : await renovarUmaVez();
      }
      if (!novo) throw falha;
      r = await enviar(metodo, caminho, corpoJson, novo); // no máximo uma nova tentativa
    }

    if (!r.ok) throw await lerFalha(r);
    if (r.status === 204) return undefined as T;
    const texto = await r.text();
    if (!texto) return undefined as T;
    try {
      return JSON.parse(texto) as T;
    } catch {
      // Ex.: portal cativo de Wi-Fi respondendo 200 com HTML.
      throw new FalhaApi(r.status, "ERRO_HTTP", "Resposta não é JSON");
    }
  }

  return {
    auth: {
      /** 204 sempre (não revela se o e-mail é permitido). 429 `LIMITE_REQUISICOES` se exceder. */
      pedirCodigo: (email: string) => chamar<void>("POST", "/auth/codigo", { corpo: { email }, auth: false }),
      verificar: (corpo: Entrada<typeof verificarCodigoLogin>) =>
        chamar<RespostaTokens>("POST", "/auth/verificar", { corpo, auth: false }),
      /** Rotação: o refresh token passado deixa de valer. Reusá-lo derruba a sessão inteira. */
      renovar: (refreshToken: string) =>
        chamar<RespostaTokens>("POST", "/auth/renovar", { corpo: { refreshToken }, auth: false }),
      sair: (refreshToken: string) => chamar<void>("POST", "/auth/sair", { corpo: { refreshToken }, auth: false }),
    },

    /** Usuário da sessão. O app chama no boot para validar a sessão. */
    eu: () => chamar<Usuario>("GET", "/eu"),

    configuracoes: {
      obter: () => chamar<Configuracoes>("GET", "/configuracoes"),
      definirLocal: (local: Entrada<typeof localConfig>) =>
        chamar<Configuracoes>("PUT", "/configuracoes/local", { corpo: local }),
    },

    tarefas: {
      listar: (o: { incluirFeitas?: boolean } = {}) =>
        chamar<Tarefa[]>("GET", o.incluirFeitas === undefined ? "/tarefas" : `/tarefas?incluirFeitas=${o.incluirFeitas}`),
      criar: (corpo: Entrada<typeof criarTarefa>) => chamar<Tarefa>("POST", "/tarefas", { corpo }),
      editar: (id: string, corpo: Entrada<typeof editarTarefa>) =>
        chamar<Tarefa>("PATCH", `/tarefas/${seg(id)}`, { corpo }),
      apagar: (id: string) => chamar<void>("DELETE", `/tarefas/${seg(id)}`),
      ordenar: (ids: string[]) => chamar<void>("PUT", "/tarefas/ordem", { corpo: { ids } }),
    },

    dispositivos: {
      gerarCodigo: () => chamar<CodigoPareamento>("POST", "/dispositivos/codigos"),
      listar: () => chamar<Dispositivo[]>("GET", "/dispositivos"),
      obter: (id: string) => chamar<Dispositivo>("GET", `/dispositivos/${seg(id)}`),
      editar: (id: string, corpo: Entrada<typeof editarDispositivo>) =>
        chamar<Dispositivo>("PATCH", `/dispositivos/${seg(id)}`, { corpo }),
      /** Revoga o token do painel. */
      remover: (id: string) => chamar<void>("DELETE", `/dispositivos/${seg(id)}`),
    },

    provedores: {
      listar: () => chamar<Provedor[]>("GET", "/provedores"),
      editar: (id: string, corpo: Entrada<typeof editarProvedor>) =>
        chamar<Provedor>("PATCH", `/provedores/${seg(id)}`, { corpo }),
    },

    uso: {
      /** Só o UsageSnapshot (números). Nunca mande cookie ou sessionKey: o backend responde 400. */
      enviar: (snapshot: Entrada<typeof usageSnapshot>) =>
        chamar<void>("POST", `/uso/${seg(snapshot.provedor)}`, { corpo: snapshot }),
    },
  };
}

export type ClienteShrink = ReturnType<typeof criarCliente>;
