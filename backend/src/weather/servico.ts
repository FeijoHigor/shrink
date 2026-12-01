// Cliente e cache do Open-Meteo (02 §3, 04 §1 "Cache").
// Cache em memória por "lat,lon" (2 casas), TTL 30 min, vencido servível até 24 h.
import { z } from "zod";
import type { DadosClima } from "@shrink/contracts";
import { diaLocal } from "../screens/datas.ts";
import { HORA, MIN, type Relogio } from "../util/tempo.ts";
import { wmo } from "./wmo.ts";

export const TTL_CLIMA_MS = 30 * MIN;
export const VENCIDO_SERVIVEL_MS = 24 * HORA;
const ESPERA_APOS_FALHA_MS = 5 * MIN;

const numeros = z.array(z.number().nullable());
export const respostaOpenMeteo = z.object({
  current: z.object({
    time: z.string(),
    temperature_2m: z.number(),
    apparent_temperature: z.number().nullable().optional(),
    weather_code: z.number().nullable(),
    is_day: z.number(),
  }),
  hourly: z.object({
    time: z.array(z.string()),
    temperature_2m: numeros,
    weather_code: numeros,
    precipitation_probability: numeros,
    is_day: numeros,
  }),
  daily: z.object({
    time: z.array(z.string()),
    temperature_2m_max: numeros,
    temperature_2m_min: numeros,
    precipitation_probability_max: numeros,
    weather_code: numeros,
  }),
});
export type PrevisaoBruta = z.infer<typeof respostaOpenMeteo>;

export interface Previsao {
  bruto: PrevisaoBruta;
  buscadoEm: Date;
}

export interface ServicoClima {
  /** Previsão do cache (fresca ou vencida há ≤ 24 h) ou null se não houver nada servível. */
  obter(lat: number, lon: number, tz: string): Promise<Previsao | null>;
  invalidar(lat: number, lon: number): void;
}

export const chaveLocal = (lat: number, lon: number) => `${lat.toFixed(2)},${lon.toFixed(2)}`;

export function urlOpenMeteo(base: string, lat: number, lon: number, tz: string): string {
  const p = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: "temperature_2m,apparent_temperature,weather_code,is_day",
    hourly: "temperature_2m,weather_code,precipitation_probability,is_day",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code",
    timezone: tz,
    forecast_days: "3",
  });
  return `${base}?${p}`;
}

export class ServicoOpenMeteo implements ServicoClima {
  private readonly cache = new Map<string, Previsao>();
  private readonly falhas = new Map<string, number>();
  private readonly emAndamento = new Map<string, Promise<Previsao | null>>();

  constructor(
    private readonly baseUrl: string,
    private readonly agora: Relogio,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  invalidar(lat: number, lon: number) {
    const k = chaveLocal(lat, lon);
    this.cache.delete(k);
    this.falhas.delete(k);
  }

  async obter(lat: number, lon: number, tz: string): Promise<Previsao | null> {
    const k = chaveLocal(lat, lon);
    const agora = this.agora().getTime();
    const atual = this.cache.get(k);
    if (atual && agora - atual.buscadoEm.getTime() < TTL_CLIMA_MS) return atual;

    const ultimaFalha = this.falhas.get(k);
    const esperar = ultimaFalha !== undefined && agora - ultimaFalha < ESPERA_APOS_FALHA_MS;
    if (!esperar) {
      let p = this.emAndamento.get(k);
      if (!p) {
        p = this.buscar(k, lat, lon, tz).finally(() => this.emAndamento.delete(k));
        this.emAndamento.set(k, p);
      }
      const nova = await p;
      if (nova) return nova;
    }
    if (atual && agora - atual.buscadoEm.getTime() <= VENCIDO_SERVIVEL_MS) return atual;
    return null;
  }

  private async buscar(k: string, lat: number, lon: number, tz: string): Promise<Previsao | null> {
    try {
      const r = await this.fetcher(urlOpenMeteo(this.baseUrl, lat, lon, tz), { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const bruto = respostaOpenMeteo.parse(await r.json());
      const prev = { bruto, buscadoEm: this.agora() };
      this.cache.set(k, prev);
      this.falhas.delete(k);
      return prev;
    } catch (e) {
      console.warn(`[clima] Open-Meteo falhou para ${k}: ${(e as Error).message}`);
      this.falhas.set(k, this.agora().getTime());
      return null;
    }
  }
}

// ---------- Formatação para a tela ----------

const grau = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${Math.round(v)}°`);
const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${Math.round(v)}%`);

const PERIODOS = [
  { nome: "de manhã", de: 6, ate: 11 },
  { nome: "à tarde", de: 12, ate: 17 },
  { nome: "à noite", de: 18, ate: 23 },
];

const juntar = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs.at(-1)}`);

/**
 * Monta os dados da tela (sem `local`) para o instante `agora`. As horas
 * são as próximas 4 múltiplas de 3 h no fuso da localização (o Open-Meteo já
 * devolve os horários locais por causa do `timezone`).
 */
export function formatarClima(bruto: PrevisaoBruta, agora: Date, tz: string): Omit<DadosClima, "local"> {
  const { current: cur, hourly: h, daily: d } = bruto;
  const infoAgora = wmo(cur.weather_code, cur.is_day === 1);

  const hoje = diaLocal(agora, tz);
  const horaAgora = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(agora),
  );
  const marcoAgora = `${hoje}T${String(horaAgora).padStart(2, "0")}:00`;

  const horas: DadosClima["horas"] = [];
  for (let i = 0; i < h.time.length && horas.length < 4; i++) {
    const t = h.time[i]!;
    const hh = Number(t.slice(11, 13));
    if (t <= marcoAgora || hh % 3 !== 0) continue;
    const info = wmo(h.weather_code[i], h.is_day[i] === 1);
    horas.push({ h: `${t.slice(11, 13)}h`, temp: grau(h.temperature_2m[i]), icone: info.icone, chuva: pct(h.precipitation_probability[i]) });
  }

  let iDia = d.time.indexOf(hoje);
  if (iDia < 0) iDia = 0;

  // Resumo: períodos de hoje com chance de precipitação ≥ 50 %.
  const periodos: string[] = [];
  let piorCodigo = -1;
  for (const p of PERIODOS) {
    let teve = false;
    h.time.forEach((t, i) => {
      if (!t.startsWith(hoje)) return;
      const hh = Number(t.slice(11, 13));
      const codigo = h.weather_code[i];
      if (hh < p.de || hh > p.ate || codigo === null || codigo === undefined) return;
      if ((h.precipitation_probability[i] ?? 0) >= 50 && wmo(codigo).precipitacao) {
        teve = true;
        piorCodigo = Math.max(piorCodigo, codigo);
      }
    });
    if (teve) periodos.push(p.nome);
  }
  const resumo = periodos.length ? `${wmo(piorCodigo).condicao} ${juntar(periodos)}` : wmo(d.weather_code[iDia]).condicao;

  return {
    agora: { temp: grau(cur.temperature_2m), condicao: infoAgora.condicao, icone: infoAgora.icone, sensacao: grau(cur.apparent_temperature) },
    hoje: {
      min: grau(d.temperature_2m_min[iDia]),
      max: grau(d.temperature_2m_max[iDia]),
      chuva: pct(d.precipitation_probability_max[iDia]),
      resumo,
    },
    horas,
  };
}
