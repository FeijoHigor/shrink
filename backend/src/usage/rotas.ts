import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { editarProvedor, usageSnapshot, type OndeRoda, type StatusUso } from "@shrink/contracts";
import { provedoresUsuario, usoSnapshots } from "../db/schema.ts";
import type { AppEnv, Deps } from "../deps.ts";
import { ultimoStatus, listarAtivos } from "../dispositivos/servico.ts";
import { ErroApi } from "../util/erros.ts";
import { iso } from "../util/tempo.ts";
import { validar } from "../util/validar.ts";

/** Provedores conhecidos no MVP. */
const CATALOGO: Record<string, { nome: string }> = { claude: { nome: "Claude" } };

const naoEncontrado = () => new ErroApi(404, "PROVEDOR_NAO_ENCONTRADO", "Provedor não encontrado");

export function lerProvedor(deps: Deps, usuarioId: string, provedor: string) {
  const l = deps.db
    .select()
    .from(provedoresUsuario)
    .where(and(eq(provedoresUsuario.usuarioId, usuarioId), eq(provedoresUsuario.provedor, provedor)))
    .get();
  return { habilitado: l?.habilitado ?? true, ondeRoda: (l?.ondeRoda ?? "dispositivo") as OndeRoda };
}

function statusDoProvedor(deps: Deps, usuarioId: string, id: string, ondeRoda: OndeRoda): StatusUso {
  if (ondeRoda === "dispositivo") {
    // Claude no plano A: o status vem do último POST /device/status do painel.
    for (const d of listarAtivos(deps, usuarioId)) {
      const s = ultimoStatus(deps, d.id);
      if (s) return s.claude.status;
    }
    return "nao_configurado";
  }
  const s = deps.db
    .select()
    .from(usoSnapshots)
    .where(and(eq(usoSnapshots.usuarioId, usuarioId), eq(usoSnapshots.provedor, id)))
    .get();
  const p = s ? usageSnapshot.safeParse(JSON.parse(s.json)) : null;
  return p?.success ? p.data.status : "nao_configurado";
}

export function rotasProvedores(deps: Deps) {
  const r = new Hono<AppEnv>();
  const montar = (usuarioId: string, id: string) => {
    const p = lerProvedor(deps, usuarioId, id);
    return { id, nome: CATALOGO[id]!.nome, ondeRoda: p.ondeRoda, habilitado: p.habilitado, status: statusDoProvedor(deps, usuarioId, id, p.ondeRoda) };
  };

  r.get("/", (c) => c.json(Object.keys(CATALOGO).map((id) => montar(c.get("usuarioId"), id))));

  r.patch("/:id", validar("json", editarProvedor), (c) => {
    const id = c.req.param("id");
    if (!CATALOGO[id]) throw naoEncontrado();
    const usuarioId = c.get("usuarioId");
    const atual = lerProvedor(deps, usuarioId, id);
    const corpo = c.req.valid("json");
    const valores = {
      habilitado: corpo.habilitado ?? atual.habilitado,
      ondeRoda: corpo.ondeRoda ?? atual.ondeRoda,
      credencialCifrada: null, // nunca guarda credencial do Claude
      atualizadoEm: iso(deps.agora()),
    };
    deps.db
      .insert(provedoresUsuario)
      .values({ usuarioId, provedor: id, ...valores })
      .onConflictDoUpdate({ target: [provedoresUsuario.usuarioId, provedoresUsuario.provedor], set: valores })
      .run();
    return c.json(montar(usuarioId, id));
  });

  return r;
}

/** POST /uso/:provedor: só UsageSnapshot estrito. Um `sessionKey` no corpo → 400. */
export function rotasUso(deps: Deps) {
  const r = new Hono<AppEnv>();
  r.post("/:provedor", validar("json", usageSnapshot), (c) => {
    const id = c.req.param("provedor");
    if (!CATALOGO[id]) throw naoEncontrado();
    const snap = c.req.valid("json");
    if (snap.provedor !== id) throw new ErroApi(400, "VALIDACAO", "provedor do corpo difere da rota");
    const usuarioId = c.get("usuarioId");
    const valores = { json: JSON.stringify(snap), recebidoEm: iso(deps.agora()) };
    deps.db
      .insert(usoSnapshots)
      .values({ usuarioId, provedor: id, ...valores })
      .onConflictDoUpdate({ target: [usoSnapshots.usuarioId, usoSnapshots.provedor], set: valores })
      .run();
    return c.body(null, 204);
  });
  return r;
}
