import { getConnInfo } from "@hono/node-server/conninfo";
import { eq } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { claimDispositivo, statusDispositivo } from "@shrink/contracts";
import { dispositivos } from "../db/schema.ts";
import type { AppEnv, Deps } from "../deps.ts";
import { claim, registrarStatus } from "../dispositivos/servico.ts";
import { calcularEtag, etagConfere, montarTelas } from "../screens/montar.ts";
import { ErroApi } from "../util/erros.ts";
import { HORA, iso } from "../util/tempo.ts";
import { validar } from "../util/validar.ts";
import { exigirDispositivo } from "./middleware.ts";

/** Janela deslizante simples em memória: 10 claims por hora por IP. */
export class LimiteTaxa {
  private readonly hits = new Map<string, number[]>();
  constructor(private readonly max: number, private readonly janelaMs: number) {}
  permitir(chave: string, agoraMs: number): boolean {
    const recentes = (this.hits.get(chave) ?? []).filter((t) => agoraMs - t < this.janelaMs);
    if (recentes.length >= this.max) {
      this.hits.set(chave, recentes);
      return false;
    }
    recentes.push(agoraMs);
    this.hits.set(chave, recentes);
    return true;
  }
}

function ipDe(c: Context, confiarProxy: boolean): string {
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

export function rotasDevice(deps: Deps) {
  const r = new Hono<AppEnv>();
  const limite = new LimiteTaxa(10, HORA);

  r.post("/claim", async (c, next) => {
    if (!limite.permitir(ipDe(c, deps.env.confiarProxy), deps.agora().getTime())) {
      throw new ErroApi(429, "LIMITE_REQUISICOES", "Muitas tentativas de pareamento. Tente em 1 hora.");
    }
    await next();
  }, validar("json", claimDispositivo), (c) => c.json(claim(deps, c.req.valid("json"))));

  const auth = exigirDispositivo(deps);

  r.get("/screens", auth, async (c) => {
    const id = c.get("dispositivoId");
    deps.db.update(dispositivos).set({ vistoEm: iso(deps.agora()) }).where(eq(dispositivos.id, id)).run();
    const telas = await montarTelas(deps, id);
    const etag = calcularEtag(telas);
    c.header("ETag", etag);
    c.header("Cache-Control", "no-cache");
    if (etagConfere(c.req.header("if-none-match"), etag)) return c.body(null, 304);
    return c.json(telas);
  });

  r.post("/status", auth, validar("json", statusDispositivo), (c) => {
    const corpo = c.req.valid("json");
    registrarStatus(deps, c.get("dispositivoId"), corpo, corpo.fw);
    return c.body(null, 204);
  });

  return r;
}
