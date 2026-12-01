import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import type { TelaIa, TelasJson } from "@shrink/contracts";
import { criarContexto } from "./ajuda.ts";

const require = createRequire(import.meta.url);
const statusOk = JSON.parse(readFileSync(require.resolve("@shrink/contracts/fixtures/status-ok.json"), "utf8"));

describe("BE-6 status do dispositivo", () => {
  it("aceita o corpo da spec, atualiza vistoEm e aparece no GET /dispositivos/:id", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    const p = await t.parear(s.accessToken);
    t.avancar(60_000);
    expect((await t.req("POST", "/v1/device/status", { token: p.deviceToken, corpo: statusOk })).status).toBe(204);
    const d = await (await t.req("GET", `/v1/dispositivos/${p.deviceId}`, { token: s.accessToken })).json();
    expect(d.status).toEqual(statusOk);
    expect(d.fw).toBe("0.3.0");
    expect(d.vistoEm).toBe("2026-11-25T17:06:00Z");
  });

  it("guarda só as últimas 100 entradas", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    const p = await t.parear(s.accessToken);
    for (let i = 0; i < 105; i++) {
      expect((await t.req("POST", "/v1/device/status", { token: p.deviceToken, corpo: { ...statusOk, uptimeS: i } })).status).toBe(204);
    }
    const linhas = t.deps.db.$client.prepare("SELECT json FROM dispositivo_status WHERE dispositivo_id = ? ORDER BY id").all(p.deviceId) as { json: string }[];
    expect(linhas).toHaveLength(100);
    expect(JSON.parse(linhas[0]!.json).uptimeS).toBe(5);
    const d = await (await t.req("GET", `/v1/dispositivos/${p.deviceId}`, { token: s.accessToken })).json();
    expect(d.status.uptimeS).toBe(104);
  });

  it("rejeita campos desconhecidos, inclusive sessionKey, no topo ou aninhado", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    const p = await t.parear(s.accessToken);
    const ruins = [
      { ...statusOk, sessionKey: "sk-ant-sid01-abc" },
      { ...statusOk, claude: { ...statusOk.claude, sessionKey: "sk-ant-sid01-abc" } },
      { ...statusOk, wifi: { ...statusOk.wifi, senha: "123" } },
      { ...statusOk, claude: { ...statusOk.claude, status: "talvez" } },
      { ...statusOk, extra: 1 },
      { fw: "1" },
    ];
    for (const corpo of ruins) {
      const r = await t.req("POST", "/v1/device/status", { token: p.deviceToken, corpo });
      expect(r.status, JSON.stringify(corpo)).toBe(400);
      expect((await r.json()).erro.codigo).toBe("VALIDACAO");
    }
    expect(t.deps.db.$client.prepare("SELECT count(*) n FROM dispositivo_status").get()).toEqual({ n: 0 });
  });
});

describe("BE-7 uso (plano B)", () => {
  const snap = {
    provedor: "claude",
    atualizadoEm: "2026-11-25T17:00:00Z",
    status: "ok",
    janelas: [
      { id: "sessao_5h", nome: "Sessão (5h)", percentual: 23, resetaEm: "2026-11-25T20:00:00Z" },
      { id: "semana", nome: "Semana", percentual: 61, resetaEm: "2026-11-28T03:00:00Z" },
    ],
  };

  it("aceita UsageSnapshot estrito", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    expect((await t.req("POST", "/v1/uso/claude", { token: s.accessToken, corpo: snap })).status).toBe(204);
  });

  it("um corpo contendo sessionKey → 400 (topo, janela, ou embrulhado)", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    const ruins = [
      { ...snap, sessionKey: "sk-ant-sid01-abc" },
      { ...snap, janelas: [{ ...snap.janelas[0], sessionKey: "sk-ant-sid01-abc" }] },
      { snapshot: snap, sessionKey: "sk-ant-sid01-abc" },
      { sessionKey: "sk-ant-sid01-abc" },
    ];
    for (const corpo of ruins) {
      const r = await t.req("POST", "/v1/uso/claude", { token: s.accessToken, corpo });
      expect(r.status, JSON.stringify(corpo)).toBe(400);
    }
    const dump = JSON.stringify(t.deps.db.$client.prepare("SELECT * FROM uso_snapshots").all());
    expect(dump).not.toContain("sk-ant");
  });

  it("valida provedor e exige login", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    expect((await t.req("POST", "/v1/uso/openai", { token: s.accessToken, corpo: { ...snap, provedor: "openai" } })).status).toBe(404);
    expect((await t.req("POST", "/v1/uso/claude", { token: s.accessToken, corpo: { ...snap, provedor: "outro" } })).status).toBe(400);
    expect((await t.req("POST", "/v1/uso/claude", { corpo: snap })).status).toBe(401);
  });

  it("com ondeRoda=app, a tela IA vem com fonte backend e o snapshot", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    const p = await t.parear(s.accessToken);
    const ia = async () =>
      ((await (await t.req("GET", "/v1/device/screens", { token: p.deviceToken })).json()) as TelasJson).telas.find((x) => x.tipo === "ia") as TelaIa;
    expect((await ia()).provedores).toEqual([{ id: "claude", nome: "Claude", fonte: "dispositivo" }]);

    const r = await t.req("PATCH", "/v1/provedores/claude", { token: s.accessToken, corpo: { ondeRoda: "app" } });
    expect(await r.json()).toMatchObject({ id: "claude", ondeRoda: "app", habilitado: true, status: "nao_configurado" });
    expect((await ia()).provedores).toEqual([{ id: "claude", nome: "Claude", fonte: "backend", snapshot: null }]);

    await t.req("POST", "/v1/uso/claude", { token: s.accessToken, corpo: snap });
    expect((await ia()).provedores[0]).toEqual({ id: "claude", nome: "Claude", fonte: "backend", snapshot: snap });
    const prov = await (await t.req("GET", "/v1/provedores", { token: s.accessToken })).json();
    expect(prov).toEqual([{ id: "claude", nome: "Claude", ondeRoda: "app", habilitado: true, status: "ok" }]);

    await t.req("PATCH", "/v1/provedores/claude", { token: s.accessToken, corpo: { habilitado: false } });
    expect((await ia()).provedores).toEqual([]);
  });

  it("no plano A, o status do provedor vem do último status do painel", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    const p = await t.parear(s.accessToken);
    await t.req("POST", "/v1/device/status", { token: p.deviceToken, corpo: { ...statusOk, claude: { status: "reconectar", ultimoOkEm: null, ultimoHttp: 401 } } });
    const prov = await (await t.req("GET", "/v1/provedores", { token: s.accessToken })).json();
    expect(prov[0]).toMatchObject({ ondeRoda: "dispositivo", status: "reconectar" });
  });
});

describe("BE-8 operação", () => {
  it("GET /health", async () => {
    const t = criarContexto();
    const r = await t.req("GET", "/health");
    expect(r.status).toBe(200);
    expect((await r.json()).ok).toBe(true);
  });

  it("rota desconhecida responde 404 no formato {erro}", async () => {
    const t = criarContexto();
    const r = await t.req("GET", "/v1/nada");
    expect(r.status).toBe(404);
    expect((await r.json()).erro.codigo).toBe("NAO_ENCONTRADO");
  });
});
