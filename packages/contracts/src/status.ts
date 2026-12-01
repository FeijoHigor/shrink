import { z } from "zod";
import { dataIso } from "./comum.ts";
import { statusUso } from "./usage.ts";

/**
 * Corpo de POST /v1/device/status (03 §1). Estrito em todos os níveis.
 * Nunca inclui o cookie nem os números de uso.
 */
export const statusDispositivo = z.strictObject({
  fw: z.string().min(1).max(32),
  uptimeS: z.number().int().min(0),
  heapLivre: z.number().int().min(0),
  heapMinimo: z.number().int().min(0),
  wifi: z.strictObject({ ssid: z.string().max(32), rssi: z.number().int().min(-127).max(0) }).nullable(),
  telaAtual: z.string().max(20).nullable(),
  claude: z.strictObject({
    status: statusUso,
    ultimoOkEm: dataIso.nullable(),
    ultimoHttp: z.number().int().min(0).max(999).nullable(),
  }),
  ultimoErro: z.string().max(120).nullable(),
});
export type StatusDispositivo = z.infer<typeof statusDispositivo>;
