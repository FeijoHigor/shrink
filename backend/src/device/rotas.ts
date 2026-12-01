import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { claimDispositivo, statusDispositivo } from "@shrink/contracts";
import { dispositivos } from "../db/schema.ts";
import type { AppEnv, Deps } from "../deps.ts";
import { claim, registrarStatus } from "../dispositivos/servico.ts";
import { calcularEtag, etagConfere, montarTelas } from "../screens/montar.ts";
import { ErroApi } from "../util/erros.ts";
import { ipDe, LimiteTaxa } from "../util/limite.ts";
import { HORA, iso } from "../util/tempo.ts";
import { validar } from "../util/validar.ts";
import { exigirDispositivo } from "./middleware.ts";

export function rotasDevice(deps: Deps) {
  const r = new Hono<AppEnv>();
  const limite = new LimiteTaxa(10, HORA); // 10 claims por hora por IP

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
