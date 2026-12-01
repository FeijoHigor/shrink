import { z } from "zod";

/** `VAR=` no .env chega como "": trata como ausente. */
const opcional = <T extends z.ZodType>(t: T) => z.preprocess((v) => (v === "" ? undefined : v), t.optional());

const esquema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().default(3000),
  DATABASE_PATH: z.string().default("./data/shrink.db"),
  JWT_SECRET: opcional(z.string().min(32)),
  ALLOWED_EMAILS: z.string().default(""),
  RESEND_API_KEY: opcional(z.string()),
  EMAIL_FROM: z.string().default("shrink <login@exemplo.com>"),
  BACKUP_DIR: opcional(z.string()),
  OPEN_METEO_URL: z.string().url().default("https://api.open-meteo.com/v1/forecast"),
  /** Só confia em X-Forwarded-For atrás do Caddy. */
  TRUST_PROXY: z.enum(["0", "1"]).default("0"),
});

export interface Env {
  producao: boolean;
  porta: number;
  caminhoBanco: string;
  jwtSecret: string;
  emailsPermitidos: Set<string>;
  resendApiKey?: string;
  emailFrom: string;
  pastaBackup?: string;
  openMeteoUrl: string;
  confiarProxy: boolean;
}

const SEGREDO_DEV = "dev-inseguro-troque-em-producao-0123456789";

export function lerEnv(fonte: NodeJS.ProcessEnv = process.env): Env {
  const e = esquema.parse(fonte);
  const producao = e.NODE_ENV === "production";
  if (producao && !e.JWT_SECRET) throw new Error("JWT_SECRET (≥ 32 caracteres) é obrigatório em produção");
  if (!e.JWT_SECRET && e.NODE_ENV === "development") console.warn("[env] JWT_SECRET ausente: usando segredo de desenvolvimento");
  return {
    producao,
    porta: e.PORT,
    caminhoBanco: e.DATABASE_PATH,
    jwtSecret: e.JWT_SECRET ?? SEGREDO_DEV,
    emailsPermitidos: new Set(e.ALLOWED_EMAILS.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)),
    resendApiKey: e.RESEND_API_KEY || undefined,
    emailFrom: e.EMAIL_FROM,
    pastaBackup: e.BACKUP_DIR || undefined,
    openMeteoUrl: e.OPEN_METEO_URL,
    confiarProxy: e.TRUST_PROXY === "1",
  };
}
