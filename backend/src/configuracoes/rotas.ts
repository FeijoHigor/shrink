import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { localConfig, type Configuracoes } from "@shrink/contracts";
import { configuracoes } from "../db/schema.ts";
import type { AppEnv, Deps } from "../deps.ts";
import { fusoValido } from "../screens/fuso.ts";
import { ErroApi } from "../util/erros.ts";
import { iso } from "../util/tempo.ts";
import { validar } from "../util/validar.ts";

export function lerConfiguracoes(deps: Deps, usuarioId: string): Configuracoes {
  const l = deps.db.select().from(configuracoes).where(eq(configuracoes.usuarioId, usuarioId)).get();
  const temLocal = l && l.localNome !== null && l.lat !== null && l.lon !== null && l.tzNome !== null;
  return {
    local: temLocal ? { nome: l.localNome!, lat: l.lat!, lon: l.lon!, tzNome: l.tzNome! } : null,
    unidades: "metrico",
  };
}

export function rotasConfiguracoes(deps: Deps) {
  const r = new Hono<AppEnv>();

  r.get("/", (c) => c.json(lerConfiguracoes(deps, c.get("usuarioId"))));

  r.put("/local", validar("json", localConfig), (c) => {
    const usuarioId = c.get("usuarioId");
    const local = c.req.valid("json");
    if (!fusoValido(local.tzNome)) throw new ErroApi(400, "VALIDACAO", `tzNome desconhecido: ${local.tzNome}`);
    const anterior = lerConfiguracoes(deps, usuarioId).local;
    const valores = {
      localNome: local.nome,
      lat: local.lat,
      lon: local.lon,
      tzNome: local.tzNome,
      unidades: "metrico",
      atualizadoEm: iso(deps.agora()),
    };
    deps.db
      .insert(configuracoes)
      .values({ usuarioId, ...valores })
      .onConflictDoUpdate({ target: configuracoes.usuarioId, set: valores })
      .run();
    // Invalida o cache do clima da localização antiga e da nova.
    if (anterior) deps.clima.invalidar(anterior.lat, anterior.lon);
    deps.clima.invalidar(local.lat, local.lon);
    return c.json(lerConfiguracoes(deps, usuarioId));
  });

  return r;
}
