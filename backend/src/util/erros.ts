import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ZodError } from "zod";
import type { CodigoErro } from "@shrink/contracts";

/** Erro de negócio com o formato {"erro": {"codigo", "mensagem"}} (03, convenções). */
export class ErroApi extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly codigo: CodigoErro | (string & {}),
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export const corpoErro = (codigo: string, mensagem: string) => ({ erro: { codigo, mensagem } });

const resumirZod = (e: ZodError): string =>
  e.issues
    .slice(0, 5)
    .map((i) => `${i.path.join(".") || "(corpo)"}: ${i.message}`)
    .join("; ");

export const tratarErro = (err: Error, c: Context) => {
  if (err instanceof ErroApi) return c.json(corpoErro(err.codigo, err.message), err.status);
  if (err instanceof HTTPException) {
    if (err.cause instanceof ZodError) return c.json(corpoErro("VALIDACAO", resumirZod(err.cause)), 400);
    const status = err.status as ContentfulStatusCode;
    const codigo = status === 400 ? "VALIDACAO" : status === 401 ? "NAO_AUTENTICADO" : "ERRO_HTTP";
    return c.json(corpoErro(codigo, err.message || "Requisição inválida"), status);
  }
  console.error("[erro]", err);
  return c.json(corpoErro("ERRO_INTERNO", "Erro interno"), 500);
};
