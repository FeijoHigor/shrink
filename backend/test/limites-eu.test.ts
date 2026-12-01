import { describe, expect, it } from "vitest";
import { usuario } from "@shrink/contracts";
import { criarApp } from "../src/app.ts";
import { LIMITES_AUTH } from "../src/auth/rotas.ts";
import { EMAIL_A, EMAIL_B, criarContexto } from "./ajuda.ts";

type CorpoErro = { erro: { codigo: string } };
const codigoDe = async (r: Response) => ((await r.json()) as CorpoErro).erro.codigo;

const json = (corpo: unknown, ip?: string) => ({
  method: "POST",
  headers: { "Content-Type": "application/json", ...(ip ? { "X-Forwarded-For": ip } : {}) },
  body: JSON.stringify(corpo),
});

/** App com TRUST_PROXY=1, para simular IPs diferentes via X-Forwarded-For. */
function appComProxy(t: ReturnType<typeof criarContexto>) {
  return criarApp({ ...t.deps, env: { ...t.deps.env, confiarProxy: true } });
}

describe("limite de requisições no auth", () => {
  it("/codigo: 5 por e-mail em 15 min, com a mesma resposta para e-mail permitido e desconhecido", async () => {
    const t = criarContexto();
    const [max] = LIMITES_AUTH.codigoPorEmail;
    for (let i = 0; i < max + 1; i++) {
      const ok = await t.req("POST", "/v1/auth/codigo", { corpo: { email: EMAIL_A } });
      const fora = await t.req("POST", "/v1/auth/codigo", { corpo: { email: "intruso@exemplo.com" } });
      expect(ok.status).toBe(i < max ? 204 : 429);
      expect(fora.status).toBe(ok.status);
      expect(await fora.text()).toBe(await ok.text());
    }
    const r = await t.req("POST", "/v1/auth/codigo", { corpo: { email: EMAIL_A } });
    expect((await r.json()).erro.codigo).toBe("LIMITE_REQUISICOES");
    // Outro e-mail não é afetado.
    expect((await t.req("POST", "/v1/auth/codigo", { corpo: { email: EMAIL_B } })).status).toBe(204);
  });

  it("/codigo: o limite por e-mail conta o e-mail normalizado e libera depois da janela", async () => {
    const t = criarContexto();
    const [max, janela] = LIMITES_AUTH.codigoPorEmail;
    for (let i = 0; i < max; i++) await t.req("POST", "/v1/auth/codigo", { corpo: { email: EMAIL_A } });
    t.mailer.enviados.clear();
    expect((await t.req("POST", "/v1/auth/codigo", { corpo: { email: ` ${EMAIL_A.toUpperCase()} ` } })).status).toBe(429);
    expect(t.mailer.enviados.size).toBe(0); // recusado não envia código
    t.avancar(janela);
    expect((await t.req("POST", "/v1/auth/codigo", { corpo: { email: EMAIL_A } })).status).toBe(204);
    expect(t.mailer.enviados.has(EMAIL_A)).toBe(true);
  });

  it("/codigo: 20 por IP por hora, cada IP com o seu contador", async () => {
    const t = criarContexto();
    const app = appComProxy(t);
    const [max, janela] = LIMITES_AUTH.codigoPorIp;
    for (let i = 0; i < max; i++) {
      expect((await app.request("/v1/auth/codigo", json({ email: `u${i}@exemplo.com` }, "203.0.113.7"))).status).toBe(204);
    }
    const r = await app.request("/v1/auth/codigo", json({ email: "outro@exemplo.com" }, "203.0.113.7"));
    expect(r.status).toBe(429);
    expect(await codigoDe(r)).toBe("LIMITE_REQUISICOES");
    expect((await app.request("/v1/auth/codigo", json({ email: EMAIL_A }, "198.51.100.1"))).status).toBe(204);
    t.avancar(janela);
    expect((await app.request("/v1/auth/codigo", json({ email: "outro@exemplo.com" }, "203.0.113.7"))).status).toBe(204);
  });

  it("/verificar: limite por IP, mesmo com corpo inválido, e outro IP segue livre", async () => {
    const t = criarContexto();
    const app = appComProxy(t);
    const [max, janela] = LIMITES_AUTH.verificarPorIp;
    for (let i = 0; i < max; i++) {
      const r = await app.request("/v1/auth/verificar", json({ email: EMAIL_A, codigo: "000000" }, "203.0.113.9"));
      expect(r.status).toBe(401);
    }
    const bloqueado = await app.request("/v1/auth/verificar", json({ email: EMAIL_A, codigo: "000000" }, "203.0.113.9"));
    expect(bloqueado.status).toBe(429);
    expect(await codigoDe(bloqueado)).toBe("LIMITE_REQUISICOES");
    expect((await app.request("/v1/auth/verificar", json({ lixo: 1 }, "203.0.113.9"))).status).toBe(429);

    // Outro IP consegue entrar normalmente.
    await app.request("/v1/auth/codigo", json({ email: EMAIL_B }, "198.51.100.2"));
    const codigo = t.mailer.enviados.get(EMAIL_B)!;
    expect((await app.request("/v1/auth/verificar", json({ email: EMAIL_B, codigo }, "198.51.100.2"))).status).toBe(200);

    t.avancar(janela);
    expect((await app.request("/v1/auth/verificar", json({ email: EMAIL_A, codigo: "000000" }, "203.0.113.9"))).status).toBe(401);
  });

  it("sem TRUST_PROXY, X-Forwarded-For é ignorado (não dá para fugir do limite trocando o header)", async () => {
    const t = criarContexto();
    const [max] = LIMITES_AUTH.verificarPorIp;
    for (let i = 0; i < max; i++) await t.app.request("/v1/auth/verificar", json({ email: EMAIL_A, codigo: "000000" }, `10.0.0.${i}`));
    expect((await t.app.request("/v1/auth/verificar", json({ email: EMAIL_A, codigo: "000000" }, "10.9.9.9"))).status).toBe(429);
  });
});

describe("GET /v1/eu", () => {
  it("devolve {id, email} do usuário logado", async () => {
    const t = criarContexto();
    const s = await t.entrar(EMAIL_B);
    const r = await t.req("GET", "/v1/eu", { token: s.accessToken });
    expect(r.status).toBe(200);
    const corpo = usuario.parse(await r.json());
    expect(corpo).toEqual({ id: s.usuario.id, email: EMAIL_B });
  });

  it("sem token → 401 NAO_AUTENTICADO; token vencido → 401 TOKEN_INVALIDO", async () => {
    const t = criarContexto();
    const sem = await t.req("GET", "/v1/eu");
    expect(sem.status).toBe(401);
    expect((await sem.json()).erro.codigo).toBe("NAO_AUTENTICADO");
    const s = await t.entrar();
    t.avancar(16 * 60_000);
    const vencido = await t.req("GET", "/v1/eu", { token: s.accessToken });
    expect(vencido.status).toBe(401);
    expect((await vencido.json()).erro.codigo).toBe("TOKEN_INVALIDO");
  });
});
