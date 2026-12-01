import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { usuarios } from "../db/schema.ts";
import type { AppEnv, Deps } from "../deps.ts";
import { ErroApi } from "../util/erros.ts";
import { conferirAccessToken } from "./servico.ts";

export const bearer = (h: string | undefined): string | null => {
  const m = h?.match(/^Bearer\s+(\S+)$/i);
  return m?.[1] ?? null;
};

/** Exige `Authorization: Bearer <accessToken>` e põe `usuarioId` no contexto. */
export const exigirUsuario = (deps: Deps) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const token = bearer(c.req.header("authorization"));
    if (!token) throw new ErroApi(401, "NAO_AUTENTICADO", "Faça login");
    const sub = await conferirAccessToken(deps, token);
    const u = deps.db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.id, sub)).get();
    if (!u) throw new ErroApi(401, "TOKEN_INVALIDO", "Token inválido");
    c.set("usuarioId", u.id);
    await next();
  });
