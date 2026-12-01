/** "YYYY-MM-DD" da data local no fuso. */
export function diaLocal(quando: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(quando);
}

const DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

const paraUtc = (dia: string): number => {
  const [a, m, d] = dia.split("-").map(Number);
  return Date.UTC(a!, m! - 1, d!);
};

/** Diferença em dias de calendário: prazo − hoje. */
export const diasEntre = (hoje: string, prazo: string): number => Math.round((paraUtc(prazo) - paraUtc(hoje)) / 86_400_000);

/**
 * Prazo já formatado em pt-BR (03 §1): `hoje`, `amanhã`, dia da semana abreviado
 * até 6 dias, `dd/mm` depois. Prazos passados vêm como `dd/mm` (com `atrasada: true`).
 */
export function formatarPrazo(prazo: string, hoje: string): string {
  const n = diasEntre(hoje, prazo);
  if (n === 0) return "hoje";
  if (n === 1) return "amanhã";
  if (n >= 2 && n <= 6) return DIAS_SEMANA[new Date(paraUtc(prazo)).getUTCDay()]!;
  const [, m, d] = prazo.split("-");
  return `${d}/${m}`;
}

const encoder = new TextEncoder();
/** Trunca para caber em `max` bytes UTF-8, sem quebrar um caractere, com "…" no fim. */
export function truncarBytes(s: string, max = 80): string {
  if (encoder.encode(s).length <= max) return s;
  const reticencias = "…"; // 3 bytes
  let out = "";
  let bytes = 0;
  for (const ch of s) {
    const b = encoder.encode(ch).length;
    if (bytes + b > max - 3) break;
    out += ch;
    bytes += b;
  }
  return out.trimEnd() + reticencias;
}
