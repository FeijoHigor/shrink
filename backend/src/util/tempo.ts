/** Relógio injetável: os testes controlam o tempo sem timers falsos. */
export type Relogio = () => Date;
export const relogioReal: Relogio = () => new Date();

/** ISO-8601 UTC sem milissegundos: 2026-11-25T14:05:00Z */
export const iso = (d: Date): string => d.toISOString().replace(/\.\d{3}Z$/, "Z");
export const somarMs = (d: Date, ms: number): Date => new Date(d.getTime() + ms);
export const MIN = 60_000;
export const HORA = 60 * MIN;
export const DIA = 24 * HORA;
