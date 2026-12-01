import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type { Usuario } from "@shrink/contracts";
import { bodyLimit } from "hono/body-limit";
import { logger } from "hono/logger";
import { exigirUsuario } from "./auth/middleware.ts";
import { rotasAuth } from "./auth/rotas.ts";
import { rotasConfiguracoes } from "./configuracoes/rotas.ts";
import { usuarios } from "./db/schema.ts";
import type { AppEnv, Deps } from "./deps.ts";
import { rotasDevice } from "./device/rotas.ts";
import { rotasDispositivos } from "./dispositivos/rotas.ts";
import { rotasTarefas } from "./tarefas/rotas.ts";
import { rotasProvedores, rotasUso } from "./usage/rotas.ts";
import { corpoErro, ErroApi, tratarErro } from "./util/erros.ts";

export function criarApp(deps: Deps, opcoes: { log?: boolean } = {}) {
  const app = new Hono<AppEnv>();

  // Log só de método, caminho, status e tempo. Nunca o corpo (BE-8).
  if (opcoes.log) app.use(logger());
  app.use(
    "*",
    bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.json(corpoErro("VALIDACAO", "Corpo grande demais"), 413) }),
  );

  app.get("/health", (c) => {
    deps.db.$client.prepare("SELECT 1").get();
    return c.json({ ok: true, agora: deps.agora().toISOString() });
  });

  const v1 = new Hono<AppEnv>();
  v1.route("/auth", rotasAuth(deps));
  v1.route("/device", rotasDevice(deps));

  const doUsuario = exigirUsuario(deps);
  v1.use("/eu", doUsuario);
  for (const p of ["/configuracoes", "/tarefas", "/dispositivos", "/provedores", "/uso"]) {
    v1.use(p, doUsuario);
    v1.use(`${p}/*`, doUsuario);
  }
  // O app chama no boot para validar a sessão.
  v1.get("/eu", (c) => {
    const u = deps.db.select({ id: usuarios.id, email: usuarios.email }).from(usuarios).where(eq(usuarios.id, c.get("usuarioId"))).get();
    if (!u) throw new ErroApi(401, "TOKEN_INVALIDO", "Token inválido");
    return c.json(u satisfies Usuario);
  });
  v1.route("/configuracoes", rotasConfiguracoes(deps));
  v1.route("/tarefas", rotasTarefas(deps));
  v1.route("/dispositivos", rotasDispositivos(deps));
  v1.route("/provedores", rotasProvedores(deps));
  v1.route("/uso", rotasUso(deps));

  app.route("/v1", v1);
  app.notFound((c) => c.json(corpoErro("NAO_ENCONTRADO", "Rota não encontrada"), 404));
  app.onError(tratarErro);
  return app;
}
