import { z } from "zod";
import { dataIso } from "./comum.ts";

export const statusUso = z.enum(["ok", "nao_configurado", "reconectar", "bloqueado", "erro"]);
export type StatusUso = z.infer<typeof statusUso>;

export const janelaUso = z.strictObject({
  id: z.string().min(1).max(15),
  nome: z.string().min(1).max(23),
  percentual: z.number().int().min(0).max(100).nullable(),
  resetaEm: dataIso.nullable(),
  usado: z.number().optional(),
  limite: z.number().optional(),
  unidade: z.enum(["%", "USD", "tokens", "req"]).optional(),
});
export type JanelaUso = z.infer<typeof janelaUso>;

/**
 * Saída normalizada de um provedor de uso de IA (03 §4).
 * `.strict()` em todos os níveis: nenhum campo extra (ex.: `sessionKey`) entra por engano.
 */
export const usageSnapshot = z.strictObject({
  provedor: z.string().min(1).max(11),
  atualizadoEm: dataIso,
  status: statusUso,
  mensagem: z.string().max(80).optional(),
  janelas: z.array(janelaUso).max(4),
});
export type UsageSnapshot = z.infer<typeof usageSnapshot>;

export const ondeRoda = z.enum(["dispositivo", "app", "backend"]);
export type OndeRoda = z.infer<typeof ondeRoda>;

export interface UsageProvider<Cred> {
  id: string;
  nome: string;
  ondeRoda: OndeRoda[];
  intervaloMinS: number;
  buscar(cred: Cred, agora: Date): Promise<UsageSnapshot>;
}
