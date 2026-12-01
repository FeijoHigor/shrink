import { z } from "zod";

const encoder = new TextEncoder();

/** Tamanho em bytes UTF-8 (o firmware conta bytes, não caracteres). */
export const bytesUtf8 = (s: string): number => encoder.encode(s).length;

/** Limite de texto das telas: ≤ 80 bytes UTF-8 (03 §1). */
export const LIMITE_TEXTO_BYTES = 80;
export const LIMITE_TELAS_BYTES = 6 * 1024;
export const LIMITE_TELAS = 6;
export const LIMITE_TAREFAS_NA_TELA = 7;

/** String de tela: ≤ 80 bytes. O JSON Schema só expressa maxLength (caracteres); o limite em bytes vale no Zod. */
export const textoTela = z
  .string()
  .max(LIMITE_TEXTO_BYTES)
  .refine((s) => bytesUtf8(s) <= LIMITE_TEXTO_BYTES, { message: "texto acima de 80 bytes UTF-8" });

export const dataIso = z.iso.datetime({ offset: false });
export const dataDia = z.iso.date();

export const erroTela = z.strictObject({
  codigo: z.string().min(1).max(40),
  mensagem: textoTela,
});
export type ErroTela = z.infer<typeof erroTela>;

/** Erro da API: {"erro": {"codigo", "mensagem"}} */
export const erroApi = z.strictObject({
  erro: z.strictObject({ codigo: z.string(), mensagem: z.string() }),
});
export type ErroApi = z.infer<typeof erroApi>;

export const CODIGOS_ERRO = {
  VALIDACAO: "VALIDACAO",
  NAO_AUTENTICADO: "NAO_AUTENTICADO",
  TOKEN_INVALIDO: "TOKEN_INVALIDO",
  CODIGO_INVALIDO: "CODIGO_INVALIDO",
  REFRESH_INVALIDO: "REFRESH_INVALIDO",
  NAO_ENCONTRADO: "NAO_ENCONTRADO",
  TAREFA_NAO_ENCONTRADA: "TAREFA_NAO_ENCONTRADA",
  DISPOSITIVO_NAO_ENCONTRADO: "DISPOSITIVO_NAO_ENCONTRADO",
  PROVEDOR_NAO_ENCONTRADO: "PROVEDOR_NAO_ENCONTRADO",
  CODIGO_PAREAMENTO_INVALIDO: "CODIGO_PAREAMENTO_INVALIDO",
  DISPOSITIVO_REVOGADO: "DISPOSITIVO_REVOGADO",
  TOKEN_DESCONHECIDO: "TOKEN_DESCONHECIDO",
  LIMITE_REQUISICOES: "LIMITE_REQUISICOES",
  ERRO_INTERNO: "ERRO_INTERNO",
} as const;
export type CodigoErro = (typeof CODIGOS_ERRO)[keyof typeof CODIGOS_ERRO];
