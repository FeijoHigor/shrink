import { Hono } from "hono";
import { corpoRefresh, pedidoCodigoLogin, verificarCodigoLogin } from "@shrink/contracts";
import type { AppEnv, Deps } from "../deps.ts";
import { ErroApi } from "../util/erros.ts";
import { validar } from "../util/validar.ts";
import { conferirCodigoLogin, criarCodigoLogin, emitirTokens, obterOuCriarUsuario, renovar, sair } from "./servico.ts";

export function rotasAuth(deps: Deps) {
  const r = new Hono<AppEnv>();

  // Responde 204 sempre: não revela quais e-mails estão permitidos.
  r.post("/codigo", validar("json", pedidoCodigoLogin), async (c) => {
    const { email } = c.req.valid("json");
    if (deps.env.emailsPermitidos.has(email)) {
      const codigo = criarCodigoLogin(deps, email);
      try {
        await deps.mailer.enviarCodigoLogin(email, codigo);
      } catch (e) {
        console.error("[auth] falha ao enviar o código", (e as Error).message);
      }
    }
    return c.body(null, 204);
  });

  r.post("/verificar", validar("json", verificarCodigoLogin), async (c) => {
    const { email, codigo } = c.req.valid("json");
    if (!deps.env.emailsPermitidos.has(email)) throw new ErroApi(401, "CODIGO_INVALIDO", "Código inválido ou expirado");
    conferirCodigoLogin(deps, email, codigo);
    const usuario = obterOuCriarUsuario(deps, email);
    return c.json(await emitirTokens(deps, usuario));
  });

  r.post("/renovar", validar("json", corpoRefresh), async (c) => c.json(await renovar(deps, c.req.valid("json").refreshToken)));

  r.post("/sair", validar("json", corpoRefresh), (c) => {
    sair(deps, c.req.valid("json").refreshToken);
    return c.body(null, 204);
  });

  return r;
}
