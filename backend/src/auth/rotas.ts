import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { corpoRefresh, pedidoCodigoLogin, verificarCodigoLogin } from "@shrink/contracts";
import type { AppEnv, Deps } from "../deps.ts";
import { ErroApi } from "../util/erros.ts";
import { ipDe, LimiteTaxa } from "../util/limite.ts";
import { HORA, MIN } from "../util/tempo.ts";
import { validar } from "../util/validar.ts";
import { conferirCodigoLogin, criarCodigoLogin, emitirTokens, obterOuCriarUsuario, renovar, sair } from "./servico.ts";

/** Limites do auth: [máximo, janela em ms]. */
export const LIMITES_AUTH = {
  codigoPorEmail: [5, 15 * MIN],
  codigoPorIp: [20, HORA],
  verificarPorIp: [20, 15 * MIN],
} as const;

const limiteExcedido = () =>
  new ErroApi(429, "LIMITE_REQUISICOES", "Muitas tentativas. Espere alguns minutos e tente de novo.");

export function rotasAuth(deps: Deps) {
  const r = new Hono<AppEnv>();
  // Por instância do app (cada criarApp, inclusive nos testes, começa zerado).
  const codigoPorEmail = new LimiteTaxa(...LIMITES_AUTH.codigoPorEmail);
  const codigoPorIp = new LimiteTaxa(...LIMITES_AUTH.codigoPorIp);
  const verificarPorIp = new LimiteTaxa(...LIMITES_AUTH.verificarPorIp);

  const porIp = (limite: LimiteTaxa) =>
    createMiddleware<AppEnv>(async (c, next) => {
      if (!limite.permitir(ipDe(c, deps.env.confiarProxy), deps.agora().getTime())) throw limiteExcedido();
      await next();
    });

  // Responde 204 sempre: não revela quais e-mails estão permitidos. O limite por e-mail
  // conta antes de olhar ALLOWED_EMAILS, então o 429 chega igual para qualquer e-mail.
  r.post("/codigo", porIp(codigoPorIp), validar("json", pedidoCodigoLogin), async (c) => {
    const { email } = c.req.valid("json");
    if (!codigoPorEmail.permitir(email, deps.agora().getTime())) throw limiteExcedido();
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

  r.post("/verificar", porIp(verificarPorIp), validar("json", verificarCodigoLogin), async (c) => {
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
