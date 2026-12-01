import { zValidator as zv } from "@hono/zod-validator";
import type { ValidationTargets } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ZodType } from "zod";

/** zValidator que joga a falha para o onError, que responde no formato {"erro": …}. */
export const validar = <T extends ZodType, Alvo extends keyof ValidationTargets>(alvo: Alvo, schema: T) =>
  zv(alvo, schema, (result) => {
    if (!result.success) throw new HTTPException(400, { cause: result.error });
  });
