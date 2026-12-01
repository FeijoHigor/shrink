// IANA → POSIX TZ para o firmware (setenv("TZ") + tzset()).
// O Brasil não tem horário de verão desde 2019, então offsets fixos bastam (03 §1, [SUPOSIÇÃO]).

export const FUSO_PADRAO = "America/Sao_Paulo";

const POSIX: Record<string, string> = {
  "America/Noronha": "<-02>2",
  "America/Sao_Paulo": "<-03>3",
  "America/Bahia": "<-03>3",
  "America/Fortaleza": "<-03>3",
  "America/Recife": "<-03>3",
  "America/Maceio": "<-03>3",
  "America/Belem": "<-03>3",
  "America/Araguaina": "<-03>3",
  "America/Santarem": "<-03>3",
  "America/Manaus": "<-04>4",
  "America/Cuiaba": "<-04>4",
  "America/Campo_Grande": "<-04>4",
  "America/Porto_Velho": "<-04>4",
  "America/Boa_Vista": "<-04>4",
  "America/Rio_Branco": "<-05>5",
  "America/Eirunepe": "<-05>5",
  UTC: "UTC0",
  "Etc/UTC": "UTC0",
  GMT: "UTC0",
};

export function fusoValido(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Offset atual do fuso em minutos (positivo a leste de UTC). */
export function offsetMin(tz: string, quando: Date): number {
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" })
    .formatToParts(quando)
    .find((p) => p.type === "timeZoneName")?.value;
  const m = partes?.match(/GMT([+-])(\d{2}):?(\d{2})?/);
  if (!m) return 0;
  const v = Number(m[2]) * 60 + Number(m[3] ?? 0);
  return m[1] === "-" ? -v : v;
}

/**
 * Converte IANA em POSIX. Fora da tabela, usa o offset de agora como fixo
 * (perde o horário de verão de zonas estrangeiras: limitação do MVP).
 */
export function posixDe(tz: string, quando: Date): string {
  const tabela = POSIX[tz];
  if (tabela) return tabela;
  const off = offsetMin(tz, quando);
  if (off === 0) return "UTC0";
  const sinal = off > 0 ? "+" : "-";
  const abs = Math.abs(off);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = abs % 60 ? String(abs % 60).padStart(2, "0") : "";
  // POSIX inverte o sinal: UTC-3 vira "<-03>3".
  const posixH = `${off > 0 ? "-" : ""}${Math.floor(abs / 60)}${mm ? `:${mm}` : ""}`;
  return `<${sinal}${hh}${mm}>${posixH}`;
}
