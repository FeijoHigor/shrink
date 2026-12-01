import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ---------- Tipos (formato observado do endpoint interno, não documentado) ----------
type Janela = { utilization: number | null; resets_at: string | null } | null;

type UsoBruto = {
  five_hour?: Janela;
  seven_day?: Janela;
  seven_day_opus?: Janela;
  seven_day_sonnet?: Janela;
  extra_usage?: {
    is_enabled: boolean;
    monthly_limit: number | null;
    used_credits: number | null;
    utilization: number | null;
  } | null;
  [k: string]: unknown;
};

// ---------- Config ----------
const BASE = process.env.CLAUDE_BASE_URL ?? "https://claude.ai";
const SESSION_KEY = process.env.CLAUDE_SESSION_KEY ?? "";
const APP_TOKEN = process.env.APP_TOKEN ?? "";
const CACHE_MS = Number(process.env.CACHE_SECONDS ?? 60) * 1000;
const PORT = Number(process.env.PORT ?? 3000);
let orgId = process.env.CLAUDE_ORG_ID || "";

if (!SESSION_KEY) {
  console.error("Defina CLAUDE_SESSION_KEY no .env");
  process.exit(1);
}

// ---------- Cliente do claude.ai ----------
class ErroClaude extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

async function claudeGet<T>(rota: string): Promise<T> {
  const res = await fetch(`${BASE}${rota}`, {
    headers: {
      Cookie: `sessionKey=${SESSION_KEY}`,
      Accept: "application/json",
      // Um User-Agent de navegador reduz bloqueios, mas não garante nada contra o Cloudflare
      "User-Agent":
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    },
  });

  if (!res.ok) {
    const corpo = await res.text();
    if (res.status === 401) throw new ErroClaude(401, "Cookie expirado ou inválido. Atualize CLAUDE_SESSION_KEY.");
    if (res.status === 403 && /cloudflare|cf-chl|challenge/i.test(corpo))
      throw new ErroClaude(403, "Bloqueado pelo Cloudflare (IP de datacenter). Veja o README.");
    throw new ErroClaude(res.status, `claude.ai respondeu ${res.status}`);
  }
  return res.json() as Promise<T>;
}

async function descobrirOrg(): Promise<string> {
  if (orgId) return orgId;
  const orgs = await claudeGet<Array<{ uuid: string; name: string; capabilities?: string[] }>>(
    "/api/organizations",
  );
  if (!orgs.length) throw new ErroClaude(404, "Nenhuma organização encontrada nessa conta.");
  // Prefere a org com capacidade de chat (a conta pessoal); senão pega a primeira
  const pessoal = orgs.find((o) => o.capabilities?.includes("chat")) ?? orgs[0];
  orgId = pessoal.uuid;
  console.log(`Organização: ${pessoal.name} (${orgId})`);
  return orgId;
}

// ---------- Normalização ----------
function janela(nome: string, j: Janela | undefined) {
  if (!j || j.utilization == null) return null;
  return {
    nome,
    percentual: Math.max(0, Math.min(100, Math.round(j.utilization))),
    resetaEm: j.resets_at,
  };
}

function normalizar(u: UsoBruto) {
  return {
    atualizadoEm: new Date().toISOString(),
    janelas: [
      janela("Sessão (5h)", u.five_hour),
      janela("Semana", u.seven_day),
      janela("Semana · Opus", u.seven_day_opus),
      janela("Semana · Sonnet", u.seven_day_sonnet),
    ].filter(Boolean),
    creditosExtras: u.extra_usage?.is_enabled
      ? {
          usados: u.extra_usage.used_credits,
          limiteMensal: u.extra_usage.monthly_limit,
          percentual: u.extra_usage.utilization,
        }
      : null,
    bruto: u, // útil enquanto o formato não é conhecido por completo
  };
}

// ---------- Cache ----------
let cache: { quando: number; dados: ReturnType<typeof normalizar> } | null = null;

async function obterUso(forcar = false) {
  if (!forcar && cache && Date.now() - cache.quando < CACHE_MS) return cache.dados;
  const id = await descobrirOrg();
  const bruto = await claudeGet<UsoBruto>(`/api/organizations/${id}/usage`);
  cache = { quando: Date.now(), dados: normalizar(bruto) };
  return cache.dados;
}

// ---------- App ----------
const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

function exigirToken(req: Request, res: Response, next: NextFunction) {
  if (!APP_TOKEN) return next();
  const header = req.headers.authorization?.replace(/^Bearer /, "");
  if (header === APP_TOKEN || req.query.token === APP_TOKEN) return next();
  res.status(401).json({ erro: "Token inválido" });
}

app.get("/api/usage", exigirToken, async (req, res) => {
  try {
    res.json(await obterUso(req.query.refresh === "1"));
  } catch (e) {
    const status = e instanceof ErroClaude ? e.status : 500;
    res.status(status).json({ erro: (e as Error).message });
  }
});

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use(express.static(path.join(__dirname, "..", "public")));

app.listen(PORT, () => console.log(`Painel em http://localhost:${PORT}`));
