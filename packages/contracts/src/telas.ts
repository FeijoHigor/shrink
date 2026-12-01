import { z } from "zod";
import { dataDia, dataIso, erroTela, LIMITE_TAREFAS_NA_TELA, LIMITE_TELAS, textoTela } from "./comum.ts";
import { usageSnapshot } from "./usage.ts";

export const iconeClima = z.enum([
  "sol", "lua", "nublado_parcial", "nublado", "neblina", "garoa",
  "chuva", "chuva_forte", "neve", "tempestade", "desconhecido",
]);
export type IconeClima = z.infer<typeof iconeClima>;

export const idTela = z.enum(["clima", "ia", "tarefas"]);
export type IdTela = z.infer<typeof idTela>;

export const configTelas = z.strictObject({
  tz: z.string().min(1).max(40),
  tzNome: z.string().min(1).max(40),
  intervaloSyncS: z.number().int().min(120).max(3600),
  intervaloClaudeS: z.number().int().min(300).max(3600),
  ordem: z.array(z.string().min(1).max(20)).max(LIMITE_TELAS),
  telaInicial: z.string().min(1).max(20),
});

export const dadosClima = z.strictObject({
  local: textoTela,
  agora: z.strictObject({ temp: textoTela, condicao: textoTela, icone: iconeClima, sensacao: textoTela }),
  hoje: z.strictObject({ min: textoTela, max: textoTela, chuva: textoTela, resumo: textoTela }),
  horas: z.array(z.strictObject({ h: textoTela, temp: textoTela, icone: iconeClima, chuva: textoTela })).max(6),
});
export type DadosClima = z.infer<typeof dadosClima>;

export const telaClima = z.strictObject({
  id: z.string().min(1).max(20),
  tipo: z.literal("clima"),
  titulo: textoTela,
  atualizadoEm: dataIso.nullable(),
  erro: erroTela.nullable(),
  dados: dadosClima.nullable(),
});

export const provedorTela = z.discriminatedUnion("fonte", [
  z.strictObject({ id: z.string().min(1).max(11), nome: textoTela, fonte: z.literal("dispositivo") }),
  z.strictObject({ id: z.string().min(1).max(11), nome: textoTela, fonte: z.literal("backend"), snapshot: usageSnapshot.nullable() }),
]);
export type ProvedorTela = z.infer<typeof provedorTela>;

export const telaIa = z.strictObject({
  id: z.string().min(1).max(20),
  tipo: z.literal("ia"),
  titulo: textoTela,
  erro: erroTela.nullable(),
  provedores: z.array(provedorTela).max(2),
});

export const itemTarefaTela = z.strictObject({
  id: z.string().min(1).max(40),
  texto: textoTela,
  prazo: textoTela.nullable(),
  atrasada: z.boolean(),
});

export const telaTarefas = z.strictObject({
  id: z.string().min(1).max(20),
  tipo: z.literal("tarefas"),
  titulo: textoTela,
  atualizadoEm: dataIso.nullable(),
  erro: erroTela.nullable(),
  dados: z.strictObject({
    total: z.number().int().min(0),
    itens: z.array(itemTarefaTela).max(LIMITE_TAREFAS_NA_TELA),
  }),
});

export const tela = z.discriminatedUnion("tipo", [telaClima, telaIa, telaTarefas]);
export type Tela = z.infer<typeof tela>;
export type TelaClima = z.infer<typeof telaClima>;
export type TelaIa = z.infer<typeof telaIa>;
export type TelaTarefas = z.infer<typeof telaTarefas>;

/** JSON das telas (GET /v1/device/screens), versão 1. */
export const telasJson = z.strictObject({
  v: z.literal(1),
  geradoEm: dataIso,
  config: configTelas,
  telas: z.array(tela).max(LIMITE_TELAS),
});
export type TelasJson = z.infer<typeof telasJson>;

// reexport para quem só precisa do formato de data
export { dataDia };
