import { criarApp } from "../src/app.ts";
import { abrirBanco } from "../src/db/index.ts";
import type { Deps } from "../src/deps.ts";
import { lerEnv } from "../src/env.ts";
import { MailerMemoria } from "../src/mail/mailer.ts";
import { ServicoOpenMeteo, type PrevisaoBruta } from "../src/weather/servico.ts";

export const EMAIL_A = "ana@exemplo.com";
export const EMAIL_B = "bia@exemplo.com";

/** Previsão falsa do Open-Meteo: 3 dias horários a partir de `dia` (horas locais). */
export function previsaoFalsa(dia = "2026-11-25", codigo = 2): PrevisaoBruta {
  const time: string[] = [];
  const [a, m, d] = dia.split("-").map(Number);
  for (let i = 0; i < 72; i++) {
    const t = new Date(Date.UTC(a!, m! - 1, d!, i));
    time.push(t.toISOString().slice(0, 16));
  }
  const hh = (t: string) => Number(t.slice(11, 13));
  return {
    current: { time: `${dia}T14:00`, temperature_2m: 24.3, apparent_temperature: 25.1, weather_code: codigo, is_day: 1 },
    hourly: {
      time,
      temperature_2m: time.map((t) => 18 + (hh(t) % 12)),
      weather_code: time.map((t) => (hh(t) >= 12 && hh(t) <= 17 ? 61 : codigo)),
      precipitation_probability: time.map((t) => (hh(t) >= 12 && hh(t) <= 17 ? 60 : 10)),
      is_day: time.map((t) => (hh(t) >= 6 && hh(t) < 19 ? 1 : 0)),
    },
    daily: {
      time: [0, 1, 2].map((k) => new Date(Date.UTC(a!, m! - 1, d! + k)).toISOString().slice(0, 10)),
      temperature_2m_max: [27.4, 26, 25],
      temperature_2m_min: [17.6, 18, 19],
      precipitation_probability_max: [60, 20, 10],
      weather_code: [61, 2, 3],
    },
  };
}

export function criarContexto(opcoes: { agora?: string } = {}) {
  let agora = new Date(opcoes.agora ?? "2026-11-25T17:05:00Z"); // 14:05 em São Paulo
  const relogio = () => new Date(agora);
  const mailer = new MailerMemoria();
  const clima = {
    chamadas: 0,
    falhar: false,
    resposta: previsaoFalsa() as PrevisaoBruta,
  };
  const fetchFalso: typeof fetch = async () => {
    clima.chamadas++;
    if (clima.falhar) return new Response("fora", { status: 503 });
    return Response.json(clima.resposta);
  };
  const env = lerEnv({ NODE_ENV: "test", ALLOWED_EMAILS: `${EMAIL_A}, ${EMAIL_B.toUpperCase()}`, JWT_SECRET: "x".repeat(40) });
  const deps: Deps = {
    env,
    db: abrirBanco(":memory:"),
    agora: relogio,
    mailer,
    clima: new ServicoOpenMeteo("https://api.open-meteo.test/v1/forecast", relogio, fetchFalso),
  };
  const app = criarApp(deps);

  /** Resposta com json() tipado como any, para os testes ficarem legíveis. */
  type Resp = Omit<Response, "json"> & { json(): Promise<any> };
  const req = async (metodo: string, caminho: string, o: { token?: string; corpo?: unknown; headers?: Record<string, string> } = {}): Promise<Resp> =>
    app.request(caminho, {
      method: metodo,
      headers: {
        ...(o.corpo !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}),
        ...o.headers,
      },
      body: o.corpo === undefined ? undefined : typeof o.corpo === "string" ? o.corpo : JSON.stringify(o.corpo),
    });

  async function entrar(email = EMAIL_A) {
    await req("POST", "/v1/auth/codigo", { corpo: { email } });
    const codigo = mailer.enviados.get(email.toLowerCase())!;
    const r = await req("POST", "/v1/auth/verificar", { corpo: { email, codigo } });
    if (r.status !== 200) throw new Error(`login falhou: ${r.status}`);
    return (await r.json()) as { accessToken: string; refreshToken: string; usuario: { id: string; email: string } };
  }

  async function parear(token: string, hwId = "a4cf12000001") {
    const c = (await (await req("POST", "/v1/dispositivos/codigos", { token })).json()) as { codigo: string };
    const r = await req("POST", "/v1/device/claim", { corpo: { codigo: c.codigo, hwId, fw: "0.1.0" } });
    if (r.status !== 200) throw new Error(`claim falhou: ${r.status}`);
    return (await r.json()) as { deviceId: string; deviceToken: string };
  }

  return {
    deps,
    app,
    req,
    entrar,
    parear,
    mailer,
    clima,
    avancar: (ms: number) => {
      agora = new Date(agora.getTime() + ms);
    },
    definirAgora: (s: string) => {
      agora = new Date(s);
    },
  };
}
