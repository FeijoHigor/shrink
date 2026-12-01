import { z } from "zod";
import { dataDia, dataIso } from "./comum.ts";
import { statusDispositivo } from "./status.ts";
import { ondeRoda, statusUso } from "./usage.ts";

// ---------- Auth ----------
export const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const pedidoCodigoLogin = z.strictObject({ email });
export const verificarCodigoLogin = z.strictObject({ email, codigo: z.string().regex(/^\d{6}$/) });
export const corpoRefresh = z.strictObject({ refreshToken: z.string().min(16).max(200) });
/** Usuário logado: vem em `respostaTokens.usuario` e em `GET /eu`. */
export const usuario = z.strictObject({ id: z.string(), email: z.string() });
export type Usuario = z.infer<typeof usuario>;
export const respostaTokens = z.strictObject({
  accessToken: z.string(),
  refreshToken: z.string(),
  usuario,
});
export type RespostaTokens = z.infer<typeof respostaTokens>;

// ---------- Configurações ----------
export const tzNome = z.string().min(1).max(40).regex(/^[A-Za-z_]+(\/[A-Za-z_+\-0-9]+)*$/);
export const localConfig = z.strictObject({
  nome: z.string().trim().min(1).max(80),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  tzNome,
});
export type LocalConfig = z.infer<typeof localConfig>;
export const configuracoes = z.strictObject({
  local: localConfig.nullable(),
  unidades: z.literal("metrico"),
});
export type Configuracoes = z.infer<typeof configuracoes>;

// ---------- Tarefas ----------
/** 1–80 caracteres (04 §1). Na tela, o backend trunca para 80 bytes. */
export const textoTarefa = z.string().trim().min(1).max(80);
export const tarefa = z.strictObject({
  id: z.string(),
  texto: z.string(),
  prazo: dataDia.nullable(),
  feita: z.boolean(),
  ordem: z.number().int(),
  criadaEm: dataIso,
  atualizadaEm: dataIso,
});
export type Tarefa = z.infer<typeof tarefa>;
export const criarTarefa = z.strictObject({ texto: textoTarefa, prazo: dataDia.nullable().optional() });
export const editarTarefa = z
  .strictObject({ texto: textoTarefa.optional(), prazo: dataDia.nullable().optional(), feita: z.boolean().optional() })
  .refine((o) => Object.keys(o).length > 0, { message: "corpo vazio" });
export const ordemTarefas = z.strictObject({ ids: z.array(z.string().min(1)).min(1).max(500) });
export const queryTarefas = z.strictObject({
  incluirFeitas: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
});

// ---------- Dispositivos ----------
export const codigoPareamentoResp = z.strictObject({ codigo: z.string(), expiraEm: dataIso });
export type CodigoPareamento = z.infer<typeof codigoPareamentoResp>;
export const dispositivo = z.strictObject({
  id: z.string(),
  nome: z.string(),
  hwId: z.string(),
  fw: z.string().nullable(),
  pareadoEm: dataIso,
  vistoEm: dataIso.nullable(),
  ordemTelas: z.array(z.string()),
  intervaloSyncS: z.number().int(),
  intervaloClaudeS: z.number().int(),
  status: statusDispositivo.nullable(),
});
export type Dispositivo = z.infer<typeof dispositivo>;
export const editarDispositivo = z
  .strictObject({
    nome: z.string().trim().min(1).max(40).optional(),
    ordemTelas: z.array(z.enum(["clima", "ia", "tarefas"])).min(1).max(6)
      .refine((a) => new Set(a).size === a.length, { message: "telas repetidas" }).optional(),
    intervaloSyncS: z.number().int().min(120).max(3600).optional(),
    intervaloClaudeS: z.number().int().min(300).max(3600).optional(),
  })
  .refine((o) => Object.keys(o).length > 0, { message: "corpo vazio" });

export const claimDispositivo = z.strictObject({
  codigo: z.string().trim().min(8).max(12),
  hwId: z.string().trim().regex(/^[0-9a-fA-F]{6,32}$/),
  fw: z.string().min(1).max(32),
});
export const respostaClaim = z.strictObject({ deviceId: z.string(), deviceToken: z.string() });

// ---------- Provedores / uso ----------
export const provedor = z.strictObject({
  id: z.string(),
  nome: z.string(),
  ondeRoda,
  habilitado: z.boolean(),
  status: statusUso,
});
export type Provedor = z.infer<typeof provedor>;
export const editarProvedor = z
  .strictObject({ habilitado: z.boolean().optional(), ondeRoda: z.enum(["dispositivo", "app"]).optional() })
  .refine((o) => Object.keys(o).length > 0, { message: "corpo vazio" });
