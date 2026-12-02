/** Consultas compartilhadas entre Início, Painel e Claude, e os textos de estado do painel. */
import { useQuery } from "@tanstack/react-query";
import type { Dispositivo, StatusDispositivo } from "@shrink/contracts";
import { comApi } from "@/sessao";

export function useDispositivos() {
  return useQuery({
    queryKey: ["dispositivos"],
    queryFn: () => comApi((api) => api.dispositivos.listar()),
    refetchInterval: 30_000,
  });
}

export function useConfiguracoes() {
  return useQuery({ queryKey: ["configuracoes"], queryFn: () => comApi((api) => api.configuracoes.obter()) });
}

/** O painel principal: o MVP tem um por conta; com vários, o visto por último. */
export function painelPrincipal(lista: Dispositivo[] | undefined): Dispositivo | null {
  if (!lista?.length) return null;
  return [...lista].sort((a, b) => (b.vistoEm ?? "").localeCompare(a.vistoEm ?? ""))[0]!;
}

/** APP-7: online se o painel foi visto há menos de 2 × o intervalo de sync. */
export function estaOnline(d: Pick<Dispositivo, "vistoEm" | "intervaloSyncS">, agora = Date.now()): boolean {
  if (!d.vistoEm) return false;
  return agora - Date.parse(d.vistoEm) < 2 * d.intervaloSyncS * 1000;
}

/** "há 25 min", "há 2 h", "há 3 dias". */
export function haQuanto(iso: string | null, agora = Date.now()): string {
  if (!iso) return "nunca";
  const min = Math.max(0, Math.round((agora - Date.parse(iso)) / 60_000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `há ${h} h`;
  return `há ${Math.round(h / 24)} dias`;
}

export function horaLocal(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Sinal em palavra (README do StatusPainel): ≥ −60 bom, −60 a −70 médio, < −70 fraco. */
export function sinal(rssi: number): "bom" | "médio" | "fraco" {
  if (rssi >= -60) return "bom";
  if (rssi >= -70) return "médio";
  return "fraco";
}

/** "shrink-A1B2", como o painel se anuncia (os 4 últimos hex do hwId). */
export const nomeBle = (hwId: string) => `shrink-${hwId.slice(-4).toUpperCase()}`;

export const NOME_TELA: Record<string, string> = { clima: "Clima", ia: "Uso de IA", tarefas: "Tarefas" };

export type EstadoClaude = StatusDispositivo["claude"]["status"];

export const TEXTO_CLAUDE: Record<EstadoClaude, { selo: string; tipo?: "ok" | "aviso" | "erro" }> = {
  ok: { selo: "Conectado", tipo: "ok" },
  nao_configurado: { selo: "Não conectado" },
  reconectar: { selo: "Desconectado", tipo: "erro" },
  bloqueado: { selo: "Bloqueado", tipo: "aviso" },
  erro: { selo: "Com erro", tipo: "aviso" },
};
