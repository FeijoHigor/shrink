import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { editarDispositivo } from "@shrink/contracts";
import { dispositivos } from "../db/schema.ts";
import type { AppEnv, Deps } from "../deps.ts";
import { iso } from "../util/tempo.ts";
import { validar } from "../util/validar.ts";
import { buscarAtivo, criarCodigoPareamento, listarAtivos, paraApi } from "./servico.ts";

export function rotasDispositivos(deps: Deps) {
  const r = new Hono<AppEnv>();

  r.post("/codigos", (c) => c.json(criarCodigoPareamento(deps, c.get("usuarioId")), 201));

  r.get("/", (c) => c.json(listarAtivos(deps, c.get("usuarioId")).map((d) => paraApi(deps, d))));

  r.get("/:id", (c) => c.json(paraApi(deps, buscarAtivo(deps, c.get("usuarioId"), c.req.param("id")))));

  r.patch("/:id", validar("json", editarDispositivo), (c) => {
    const d = buscarAtivo(deps, c.get("usuarioId"), c.req.param("id"));
    const corpo = c.req.valid("json");
    const mudanca: Partial<typeof dispositivos.$inferInsert> = {};
    if (corpo.nome !== undefined) mudanca.nome = corpo.nome;
    if (corpo.ordemTelas !== undefined) mudanca.ordemTelas = JSON.stringify(corpo.ordemTelas);
    if (corpo.intervaloSyncS !== undefined) mudanca.intervaloSyncS = corpo.intervaloSyncS;
    if (corpo.intervaloClaudeS !== undefined) mudanca.intervaloClaudeS = corpo.intervaloClaudeS;
    deps.db.update(dispositivos).set(mudanca).where(eq(dispositivos.id, d.id)).run();
    return c.json(paraApi(deps, buscarAtivo(deps, c.get("usuarioId"), d.id)));
  });

  // Revoga: a linha fica (soft delete) para o próximo sync receber DISPOSITIVO_REVOGADO.
  r.delete("/:id", (c) => {
    const d = buscarAtivo(deps, c.get("usuarioId"), c.req.param("id"));
    deps.db.update(dispositivos).set({ revogadoEm: iso(deps.agora()) }).where(eq(dispositivos.id, d.id)).run();
    return c.body(null, 204);
  });

  return r;
}
