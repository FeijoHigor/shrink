import { and, desc, eq, isNull } from "drizzle-orm";
import { sign, verify } from "hono/jwt";
import { codigosLogin, sessoesApp, usuarios } from "../db/schema.ts";
import type { Deps } from "../deps.ts";
import { codigoLogin, iguaisSeguro, refreshToken, sha256 } from "../util/cripto.ts";
import { ErroApi } from "../util/erros.ts";
import { novoId } from "../util/ids.ts";
import { DIA, iso, MIN, somarMs } from "../util/tempo.ts";

export const VALIDADE_CODIGO_MS = 10 * MIN;
export const MAX_TENTATIVAS = 5;
export const VALIDADE_ACCESS_S = 15 * 60;
export const VALIDADE_REFRESH_MS = 60 * DIA;

/** Cria um código de login (invalida os anteriores do mesmo e-mail) e devolve o código em claro. */
export function criarCodigoLogin(deps: Deps, email: string): string {
  const agora = deps.agora();
  const codigo = codigoLogin();
  deps.db.transaction((tx) => {
    tx.update(codigosLogin)
      .set({ usadoEm: iso(agora) })
      .where(and(eq(codigosLogin.usuarioEmail, email), isNull(codigosLogin.usadoEm)))
      .run();
    tx.insert(codigosLogin)
      .values({
        id: novoId("cl"),
        usuarioEmail: email,
        codigoHash: sha256(`${email}:${codigo}`),
        expiraEm: iso(somarMs(agora, VALIDADE_CODIGO_MS)),
      })
      .run();
  });
  return codigo;
}

const codigoInvalido = () => new ErroApi(401, "CODIGO_INVALIDO", "Código inválido ou expirado");

/** Confere o código. 5 erros invalidam o código. */
export function conferirCodigoLogin(deps: Deps, email: string, codigo: string): void {
  const agora = iso(deps.agora());
  const linha = deps.db
    .select()
    .from(codigosLogin)
    .where(and(eq(codigosLogin.usuarioEmail, email), isNull(codigosLogin.usadoEm)))
    .orderBy(desc(codigosLogin.expiraEm))
    .get();
  if (!linha || linha.expiraEm <= agora || linha.tentativas >= MAX_TENTATIVAS) throw codigoInvalido();
  if (!iguaisSeguro(linha.codigoHash, sha256(`${email}:${codigo}`))) {
    const tentativas = linha.tentativas + 1;
    deps.db
      .update(codigosLogin)
      .set({ tentativas, usadoEm: tentativas >= MAX_TENTATIVAS ? agora : null })
      .where(eq(codigosLogin.id, linha.id))
      .run();
    throw codigoInvalido();
  }
  deps.db.update(codigosLogin).set({ usadoEm: agora }).where(eq(codigosLogin.id, linha.id)).run();
}

export function obterOuCriarUsuario(deps: Deps, email: string) {
  const existente = deps.db.select().from(usuarios).where(eq(usuarios.email, email)).get();
  if (existente) return existente;
  const novo = { id: novoId("usr"), email, criadoEm: iso(deps.agora()) };
  deps.db.insert(usuarios).values(novo).run();
  return novo;
}

export async function gerarAccessToken(deps: Deps, usuarioId: string): Promise<string> {
  const agoraS = Math.floor(deps.agora().getTime() / 1000);
  return sign({ sub: usuarioId, iat: agoraS, exp: agoraS + VALIDADE_ACCESS_S }, deps.env.jwtSecret, "HS256");
}

/** Valida o JWT com o relógio injetado (não com Date.now). Devolve o `sub`. */
export async function conferirAccessToken(deps: Deps, token: string): Promise<string> {
  let payload: Record<string, unknown>;
  try {
    // exp conferido abaixo com o relógio injetado
    payload = await verify(token, deps.env.jwtSecret, { alg: "HS256", exp: false, nbf: false, iat: false });
  } catch {
    throw new ErroApi(401, "TOKEN_INVALIDO", "Token inválido");
  }
  const exp = typeof payload.exp === "number" ? payload.exp : 0;
  if (exp * 1000 <= deps.agora().getTime()) throw new ErroApi(401, "TOKEN_INVALIDO", "Token expirado");
  if (typeof payload.sub !== "string") throw new ErroApi(401, "TOKEN_INVALIDO", "Token inválido");
  return payload.sub;
}

function criarSessao(deps: Deps, usuarioId: string, tx: Pick<Deps["db"], "insert"> = deps.db) {
  const token = refreshToken();
  const agora = deps.agora();
  const id = novoId("ses");
  tx.insert(sessoesApp)
    .values({
      id,
      usuarioId,
      refreshHash: sha256(token),
      criadaEm: iso(agora),
      expiraEm: iso(somarMs(agora, VALIDADE_REFRESH_MS)),
    })
    .run();
  return { id, token };
}

export async function emitirTokens(deps: Deps, usuario: { id: string; email: string }) {
  const sessao = criarSessao(deps, usuario.id);
  return {
    accessToken: await gerarAccessToken(deps, usuario.id),
    refreshToken: sessao.token,
    usuario: { id: usuario.id, email: usuario.email },
  };
}

/** Revoga a sessão e todas as que a substituíram (a "família" segue a cadeia substituida_por). */
function revogarFamilia(deps: Deps, sessaoId: string) {
  const agora = iso(deps.agora());
  let id: string | null = sessaoId;
  const vistos = new Set<string>();
  while (id && !vistos.has(id)) {
    vistos.add(id);
    const s = deps.db.select().from(sessoesApp).where(eq(sessoesApp.id, id)).get();
    if (!s) break;
    if (!s.revogadaEm) deps.db.update(sessoesApp).set({ revogadaEm: agora }).where(eq(sessoesApp.id, id)).run();
    id = s.substituidaPor;
  }
}

const refreshInvalido = () => new ErroApi(401, "REFRESH_INVALIDO", "Sessão inválida. Entre de novo.");

/** Rotação: o refresh anterior deixa de valer. Reuso de um já substituído revoga a família inteira. */
export async function renovar(deps: Deps, token: string) {
  const s = deps.db.select().from(sessoesApp).where(eq(sessoesApp.refreshHash, sha256(token))).get();
  if (!s) throw refreshInvalido();
  if (s.substituidaPor) {
    console.warn(`[auth] reuso de refresh token detectado (usuário ${s.usuarioId}); família revogada`);
    revogarFamilia(deps, s.id);
    throw refreshInvalido();
  }
  if (s.revogadaEm || s.expiraEm <= iso(deps.agora())) throw refreshInvalido();
  const usuario = deps.db.select().from(usuarios).where(eq(usuarios.id, s.usuarioId)).get();
  if (!usuario) throw refreshInvalido();
  const nova = deps.db.transaction((tx) => {
    const n = criarSessao(deps, usuario.id, tx);
    tx.update(sessoesApp).set({ substituidaPor: n.id }).where(eq(sessoesApp.id, s.id)).run();
    return n;
  });
  return {
    accessToken: await gerarAccessToken(deps, usuario.id),
    refreshToken: nova.token,
    usuario: { id: usuario.id, email: usuario.email },
  };
}

export function sair(deps: Deps, token: string) {
  const s = deps.db.select().from(sessoesApp).where(eq(sessoesApp.refreshHash, sha256(token))).get();
  if (s) revogarFamilia(deps, s.id);
}
