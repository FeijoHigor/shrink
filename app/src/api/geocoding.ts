/** Busca de cidades no Geocoding do Open-Meteo (APP-5), direto do app, sem chave. */
import type { LocalConfig } from "@shrink/contracts";
import { GEOCODING_URL } from "@/config";

interface ResultadoBruto {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  country?: string;
  country_code?: string;
  admin1?: string;
}

export interface Lugar {
  id: number;
  cidade: string;
  /** "Paraná, Brasil" */
  regiao: string;
  /** O que vai para `PUT /configuracoes/local`. */
  local: LocalConfig;
}

/** Siglas dos estados, para o nome curto que o painel mostra ("Curitiba, PR"). */
const UF: Record<string, string> = {
  Acre: "AC", Alagoas: "AL", Amapá: "AP", Amazonas: "AM", Bahia: "BA", Ceará: "CE",
  "Distrito Federal": "DF", "Espírito Santo": "ES", Goiás: "GO", Maranhão: "MA",
  "Mato Grosso": "MT", "Mato Grosso do Sul": "MS", "Minas Gerais": "MG", Pará: "PA",
  Paraíba: "PB", Paraná: "PR", Pernambuco: "PE", Piauí: "PI", "Rio de Janeiro": "RJ",
  "Rio Grande do Norte": "RN", "Rio Grande do Sul": "RS", Rondônia: "RO", Roraima: "RR",
  "Santa Catarina": "SC", "São Paulo": "SP", Sergipe: "SE", Tocantins: "TO",
};

/** Nome que vai para o backend: "Curitiba, PR" no Brasil, "Lisboa, Portugal" fora. */
export function nomeCurto(cidade: string, regiao?: string, codigoPais?: string, pais?: string): string {
  const uf = codigoPais === "BR" && regiao ? (UF[regiao] ?? (regiao.length === 2 ? regiao : undefined)) : undefined;
  const nome = uf ? `${cidade}, ${uf}` : pais && codigoPais !== "BR" ? `${cidade}, ${pais}` : cidade;
  return nome.length <= 80 ? nome : cidade.slice(0, 80);
}

export async function buscarCidades(termo: string, sinal?: AbortSignal): Promise<Lugar[]> {
  const q = termo.trim();
  if (q.length < 2) return [];
  const url = `${GEOCODING_URL}?name=${encodeURIComponent(q)}&count=10&language=pt&format=json`;
  const r = await fetch(url, { signal: sinal });
  if (!r.ok) throw new Error(`Busca de cidades falhou (HTTP ${r.status})`);
  const corpo = (await r.json()) as { results?: ResultadoBruto[] };
  return (corpo.results ?? []).map((x) => ({
    id: x.id,
    cidade: x.name,
    regiao: [x.admin1, x.country].filter(Boolean).join(", "),
    local: {
      nome: nomeCurto(x.name, x.admin1, x.country_code, x.country),
      lat: Math.round(x.latitude * 1e4) / 1e4,
      lon: Math.round(x.longitude * 1e4) / 1e4,
      // Sem fuso no resultado (raro): o backend aceita UTC.
      tzNome: x.timezone || "UTC",
    },
  }));
}
