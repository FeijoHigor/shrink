import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";

/** Janela deslizante simples em memória. Cada instância de `criarApp` tem os seus contadores. */
export class LimiteTaxa {
  private readonly hits = new Map<string, number[]>();
  constructor(private readonly max: number, private readonly janelaMs: number) {}

  /** Conta a tentativa e diz se ela cabe no limite. Tentativas recusadas não contam. */
  permitir(chave: string, agoraMs: number): boolean {
    const recentes = (this.hits.get(chave) ?? []).filter((t) => agoraMs - t < this.janelaMs);
    if (recentes.length >= this.max) {
      this.hits.set(chave, recentes);
      return false;
    }
    recentes.push(agoraMs);
    this.hits.set(chave, recentes);
    if (this.hits.size > 10_000) this.limpar(agoraMs);
    return true;
  }

  /** Tira as chaves sem tentativas na janela, para o mapa não crescer com chaves escolhidas por quem ataca. */
  limpar(agoraMs: number): void {
    for (const [chave, ts] of this.hits) {
      if (!ts.some((t) => agoraMs - t < this.janelaMs)) this.hits.delete(chave);
    }
  }
}

/** IP do cliente. Com `TRUST_PROXY=1`, o primeiro do `X-Forwarded-For` (o Caddy põe). */
export function ipDe(c: Context, confiarProxy: boolean): string {
  if (confiarProxy) {
    const xff = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
    if (xff) return xff;
  }
  try {
    return getConnInfo(c).remote.address ?? "desconhecido";
  } catch {
    return "desconhecido"; // app.request() nos testes não tem socket
  }
}
