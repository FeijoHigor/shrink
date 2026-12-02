/**
 * Temperatura e condição de agora para o widget Clima do Início, direto do Open-Meteo
 * (como a busca de cidades). O backend não tem rota de clima para o app: o clima só vai
 * nas telas do painel. Os textos são os de backend/src/weather/wmo.ts, em minúsculas.
 */
import { useQuery } from "@tanstack/react-query";
import type { LocalConfig } from "@shrink/contracts";

const CONDICAO: Record<number, string> = {
  0: "céu limpo", 1: "predomínio de sol", 2: "parcialmente nublado", 3: "nublado",
  45: "neblina", 48: "neblina com geada",
  51: "garoa fraca", 53: "garoa", 55: "garoa forte", 56: "garoa congelante", 57: "garoa congelante forte",
  61: "chuva fraca", 63: "chuva", 65: "chuva forte", 66: "chuva congelante", 67: "chuva congelante forte",
  71: "neve fraca", 73: "neve", 75: "neve forte", 77: "grãos de neve",
  80: "pancadas de chuva fraca", 81: "pancadas de chuva", 82: "pancadas de chuva forte", 85: "pancadas de neve", 86: "pancadas de neve forte",
  95: "trovoada", 96: "trovoada com granizo", 99: "trovoada com granizo forte",
};

export interface ClimaAgora {
  temp: string;
  condicao: string;
}

async function buscarClima(l: LocalConfig, sinal?: AbortSignal): Promise<ClimaAgora> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${l.lat}&longitude=${l.lon}&current=temperature_2m,weather_code&timezone=${encodeURIComponent(l.tzNome)}`;
  const r = await fetch(url, { signal: sinal });
  if (!r.ok) throw new Error(`Clima indisponível (HTTP ${r.status})`);
  const corpo = (await r.json()) as { current?: { temperature_2m?: number; weather_code?: number } };
  const t = corpo.current?.temperature_2m;
  const w = corpo.current?.weather_code;
  return { temp: t === undefined ? "—" : `${Math.round(t)}°`, condicao: (w !== undefined && CONDICAO[w]) || "sem dados" };
}

export function useClima(local: LocalConfig | null | undefined) {
  return useQuery({
    queryKey: ["clima", local?.lat, local?.lon],
    queryFn: ({ signal }) => buscarClima(local!, signal),
    enabled: !!local,
    staleTime: 30 * 60_000,
  });
}
