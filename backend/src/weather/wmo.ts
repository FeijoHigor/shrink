// Código WMO do Open-Meteo → ícone do contrato + condição em pt-BR (03 §1).
import type { IconeClima } from "@shrink/contracts";

export interface InfoWmo {
  icone: IconeClima;
  condicao: string;
  /** Tem precipitação (para o resumo do dia). */
  precipitacao: boolean;
}

export const TABELA_WMO: Record<number, InfoWmo> = {
  0: { icone: "sol", condicao: "Céu limpo", precipitacao: false },
  1: { icone: "sol", condicao: "Predomínio de sol", precipitacao: false },
  2: { icone: "nublado_parcial", condicao: "Parcialmente nublado", precipitacao: false },
  3: { icone: "nublado", condicao: "Nublado", precipitacao: false },
  45: { icone: "neblina", condicao: "Neblina", precipitacao: false },
  48: { icone: "neblina", condicao: "Neblina com geada", precipitacao: false },
  51: { icone: "garoa", condicao: "Garoa fraca", precipitacao: true },
  53: { icone: "garoa", condicao: "Garoa", precipitacao: true },
  55: { icone: "garoa", condicao: "Garoa forte", precipitacao: true },
  56: { icone: "garoa", condicao: "Garoa congelante", precipitacao: true },
  57: { icone: "garoa", condicao: "Garoa congelante forte", precipitacao: true },
  61: { icone: "chuva", condicao: "Chuva fraca", precipitacao: true },
  63: { icone: "chuva", condicao: "Chuva", precipitacao: true },
  65: { icone: "chuva_forte", condicao: "Chuva forte", precipitacao: true },
  66: { icone: "chuva", condicao: "Chuva congelante", precipitacao: true },
  67: { icone: "chuva_forte", condicao: "Chuva congelante forte", precipitacao: true },
  71: { icone: "neve", condicao: "Neve fraca", precipitacao: true },
  73: { icone: "neve", condicao: "Neve", precipitacao: true },
  75: { icone: "neve", condicao: "Neve forte", precipitacao: true },
  77: { icone: "neve", condicao: "Grãos de neve", precipitacao: true },
  80: { icone: "chuva", condicao: "Pancadas de chuva fraca", precipitacao: true },
  81: { icone: "chuva", condicao: "Pancadas de chuva", precipitacao: true },
  82: { icone: "chuva_forte", condicao: "Pancadas de chuva forte", precipitacao: true },
  85: { icone: "neve", condicao: "Pancadas de neve", precipitacao: true },
  86: { icone: "neve", condicao: "Pancadas de neve forte", precipitacao: true },
  95: { icone: "tempestade", condicao: "Trovoada", precipitacao: true },
  96: { icone: "tempestade", condicao: "Trovoada com granizo", precipitacao: true },
  99: { icone: "tempestade", condicao: "Trovoada com granizo forte", precipitacao: true },
};

export const CODIGOS_WMO = Object.keys(TABELA_WMO).map(Number);

const DESCONHECIDO: InfoWmo = { icone: "desconhecido", condicao: "Sem dados", precipitacao: false };

/** `sol` vira `lua` à noite (is_day = 0). */
export function wmo(codigo: number | null | undefined, eDia = true): InfoWmo {
  const info = codigo === null || codigo === undefined ? undefined : TABELA_WMO[codigo];
  if (!info) return DESCONHECIDO;
  if (!eDia && info.icone === "sol") return { ...info, icone: "lua" };
  return info;
}
