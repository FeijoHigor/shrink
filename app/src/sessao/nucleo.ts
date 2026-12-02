/**
 * Sessão do app, sem React e sem módulos nativos (o armazenamento é injetado), para poder
 * ser testada no Node contra o backend de verdade (`scripts/testar-sessao.ts`).
 *
 * Regras (03 §2 e backend/README.md):
 * - O access token (15 min) fica só em memória; o refresh token fica no armazenamento seguro.
 * - O refresh é rotativo com detecção de reuso: duas renovações com o mesmo refresh derrubam
 *   a sessão. Por isso TODA renovação (no boot e a do cliente num 401) passa por uma única
 *   promessa em voo neste módulo, e o refresh novo é gravado antes de a promessa resolver.
 * - No boot não há access token, e o backend responde `NAO_AUTENTICADO` (que o cliente não
 *   renova sozinho). `garantirAcesso()` renova antes da primeira chamada.
 */
import { criarCliente, FalhaApi, type ClienteShrink, type FetchLike, type RespostaTokens, type Usuario } from "@shrink/contracts";
import type { SessaoGuardada } from "./armazenamento.ts";

export interface Armazenamento {
  lerSessao(): Promise<SessaoGuardada | null>;
  gravarSessao(s: SessaoGuardada): Promise<void>;
  apagarSessao(): Promise<void>;
}

export type EstadoSessao =
  | { fase: "carregando" }
  | { fase: "deslogado"; motivo?: string }
  | { fase: "logado"; usuario: Usuario };

export function criarSessao(opcoes: { baseUrl: string; armazenamento: Armazenamento; fetch?: FetchLike }) {
  const { armazenamento } = opcoes;
  let estado: EstadoSessao = { fase: "carregando" };
  let accessToken: string | null = null;
  let refreshToken: string | null = null;
  let renovacao: Promise<string | null> | null = null;
  let boot: Promise<void> | null = null;
  const ouvintes = new Set<() => void>();

  const mudar = (novo: EstadoSessao) => {
    estado = novo;
    for (const o of ouvintes) o();
  };

  async function aplicarTokens(t: RespostaTokens) {
    // Grava primeiro: se o app morrer aqui, o refresh velho já não vale no backend.
    await armazenamento.gravarSessao({ refreshToken: t.refreshToken, usuario: t.usuario });
    refreshToken = t.refreshToken;
    accessToken = t.accessToken;
    if (estado.fase !== "logado" || estado.usuario.id !== t.usuario.id) mudar({ fase: "logado", usuario: t.usuario });
  }

  async function encerrarLocal(motivo?: string) {
    accessToken = null;
    refreshToken = null;
    await armazenamento.apagarSessao().catch(() => {});
    mudar({ fase: "deslogado", motivo });
  }

  /** Uma única renovação em voo. Devolve o access token novo, ou null se não há sessão. */
  function renovar(): Promise<string | null> {
    if (renovacao) return renovacao;
    const rt = refreshToken;
    if (!rt) return Promise.resolve(null);
    renovacao = (async () => {
      try {
        const t = await api.auth.renovar(rt);
        await aplicarTokens(t);
        return t.accessToken;
      } catch (e) {
        if (e instanceof FalhaApi && e.codigo === "REFRESH_INVALIDO") {
          await encerrarLocal("Sua sessão expirou. Entre de novo.");
        }
        throw e;
      }
    })().finally(() => {
      renovacao = null;
    });
    return renovacao;
  }

  const api: ClienteShrink = criarCliente({
    baseUrl: opcoes.baseUrl,
    accessToken: () => accessToken,
    renovar,
    fetch: opcoes.fetch,
  });

  return {
    api,
    obterEstado: () => estado,
    assinar(o: () => void) {
      ouvintes.add(o);
      return () => void ouvintes.delete(o);
    },

    /**
     * Lê a sessão guardada e tenta renovar. Idempotente (StrictMode monta duas vezes).
     * Sem rede, entra como logado com o usuário guardado; a renovação é tentada de novo
     * na próxima chamada, por `garantirAcesso()`.
     */
    iniciar(): Promise<void> {
      boot ??= (async () => {
        const guardada = await armazenamento.lerSessao().catch(() => null);
        if (!guardada) return mudar({ fase: "deslogado" });
        refreshToken = guardada.refreshToken;
        try {
          await renovar();
        } catch (e) {
          if (e instanceof FalhaApi && e.codigo === "REFRESH_INVALIDO") return; // já deslogou
          mudar({ fase: "logado", usuario: guardada.usuario });
        }
      })();
      return boot;
    },

    /** Chame antes de usar `api`: renova se ainda não houver access token. */
    async garantirAcesso(): Promise<void> {
      if (!accessToken && refreshToken) await renovar();
    },

    pedirCodigo: (email: string) => api.auth.pedirCodigo(email),

    async entrar(email: string, codigo: string): Promise<void> {
      const t = await api.auth.verificar({ email, codigo });
      await aplicarTokens(t);
    },

    /** Revoga no backend (APP-1) e limpa o celular mesmo se o backend não responder. */
    async sair(): Promise<void> {
      const rt = refreshToken;
      if (renovacao) await renovacao.catch(() => {});
      const atual = refreshToken ?? rt;
      try {
        if (atual) await api.auth.sair(atual);
      } catch {
        // Sem rede: o refresh expira sozinho em 60 dias. O celular esquece de qualquer jeito.
      }
      await encerrarLocal();
    },
  };
}

export type Sessao = ReturnType<typeof criarSessao>;
