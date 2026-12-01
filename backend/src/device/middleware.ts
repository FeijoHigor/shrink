import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { bearer } from "../auth/middleware.ts";
import { dispositivos } from "../db/schema.ts";
import type { AppEnv, Deps } from "../deps.ts";
import { sha256 } from "../util/cripto.ts";
import { ErroApi } from "../util/erros.ts";

/**
 * Token do dispositivo (03 §2, "Revogação × erro transitório"):
 * - existe e revogado → 401 DISPOSITIVO_REVOGADO (o firmware volta ao provisionamento);
 * - ausente/desconhecido → 401 TOKEN_DESCONHECIDO (o firmware trata como transitório).
 */
export const exigirDispositivo = (deps: Deps) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const token = bearer(c.req.header("authorization"));
    const d = token
      ? deps.db
          .select({ id: dispositivos.id, revogadoEm: dispositivos.revogadoEm })
          .from(dispositivos)
          .where(eq(dispositivos.tokenHash, sha256(token)))
          .get()
      : undefined;
    if (!d) throw new ErroApi(401, "TOKEN_DESCONHECIDO", "Token do dispositivo desconhecido");
    if (d.revogadoEm) throw new ErroApi(401, "DISPOSITIVO_REVOGADO", "Dispositivo removido da conta");
    c.set("dispositivoId", d.id);
    await next();
  });
