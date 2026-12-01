import { describe, expect, it } from "vitest";
import { EMAIL_B, criarContexto } from "./ajuda.ts";

describe("BE-3 pareamento", () => {
  it("gera código de 8 caracteres base32 sem ambiguidade, com 10 min", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    const r = await t.req("POST", "/v1/dispositivos/codigos", { token: tk });
    expect(r.status).toBe(201);
    const { codigo, expiraEm } = await r.json();
    expect(codigo).toMatch(/^[A-HJKMNP-TV-Z2-9]{4}-[A-HJKMNP-TV-Z2-9]{4}$/);
    expect(new Date(expiraEm).getTime() - t.deps.agora().getTime()).toBe(10 * 60_000);
  });

  it("claim devolve deviceId e token; o token só existe em hash no banco", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    const { deviceId, deviceToken } = await t.parear(tk);
    expect(deviceId).toMatch(/^dev_/);
    expect(deviceToken).toMatch(/^[0-9a-f]{64}$/);
    const dump = JSON.stringify(t.deps.db.$client.prepare("SELECT * FROM dispositivos").all());
    expect(dump).not.toContain(deviceToken);
    const lista = await (await t.req("GET", "/v1/dispositivos", { token: tk })).json();
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ id: deviceId, hwId: "a4cf12000001", nome: "shrink", fw: "0.1.0" });
    expect(JSON.stringify(lista)).not.toContain(deviceToken);
  });

  it("aceita o código sem hífen e em minúsculas", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    const { codigo } = await (await t.req("POST", "/v1/dispositivos/codigos", { token: tk })).json();
    const r = await t.req("POST", "/v1/device/claim", { corpo: { codigo: codigo.replace("-", "").toLowerCase(), hwId: "a4cf12000009", fw: "1" } });
    expect(r.status).toBe(200);
  });

  it("código usado → 409; código expirado → 409; código inventado → 409", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    const { codigo } = await (await t.req("POST", "/v1/dispositivos/codigos", { token: tk })).json();
    const corpo = { codigo, hwId: "a4cf12000001", fw: "0.1.0" };
    expect((await t.req("POST", "/v1/device/claim", { corpo })).status).toBe(200);
    const usado = await t.req("POST", "/v1/device/claim", { corpo });
    expect(usado.status).toBe(409);
    expect((await usado.json()).erro.codigo).toBe("CODIGO_PAREAMENTO_INVALIDO");

    const { codigo: c2 } = await (await t.req("POST", "/v1/dispositivos/codigos", { token: tk })).json();
    t.avancar(10 * 60_000);
    expect((await t.req("POST", "/v1/device/claim", { corpo: { ...corpo, codigo: c2 } })).status).toBe(409);
    expect((await t.req("POST", "/v1/device/claim", { corpo: { ...corpo, codigo: "AAAA-BBBB" } })).status).toBe(409);
  });

  it("re-claim do mesmo hwId reaproveita o dispositivo e invalida o token antigo", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    const p1 = await t.parear(tk, "A4CF12000001");
    const p2 = await t.parear(tk, "a4cf12000001");
    expect(p2.deviceId).toBe(p1.deviceId);
    expect(p2.deviceToken).not.toBe(p1.deviceToken);
    expect(await (await t.req("GET", "/v1/dispositivos", { token: tk })).json()).toHaveLength(1);
    const velho = await t.req("GET", "/v1/device/screens", { token: p1.deviceToken });
    expect(velho.status).toBe(401);
    expect((await velho.json()).erro.codigo).toBe("TOKEN_DESCONHECIDO");
    expect((await t.req("GET", "/v1/device/screens", { token: p2.deviceToken })).status).toBe(200);
  });

  it("revogação: DISPOSITIVO_REVOGADO só para token revogado; o resto é TOKEN_DESCONHECIDO", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    const p = await t.parear(tk);
    expect((await t.req("DELETE", `/v1/dispositivos/${p.deviceId}`, { token: tk })).status).toBe(204);
    for (const rota of [["GET", "/v1/device/screens"], ["POST", "/v1/device/status"]] as const) {
      const r = await t.req(rota[0], rota[1], { token: p.deviceToken, corpo: rota[0] === "POST" ? {} : undefined });
      expect(r.status).toBe(401);
      expect((await r.json()).erro.codigo).toBe("DISPOSITIVO_REVOGADO");
    }
    const desconhecido = await t.req("GET", "/v1/device/screens", { token: "f".repeat(64) });
    expect(desconhecido.status).toBe(401);
    expect((await desconhecido.json()).erro.codigo).toBe("TOKEN_DESCONHECIDO");
    const semToken = await t.req("GET", "/v1/device/screens");
    expect((await semToken.json()).erro.codigo).toBe("TOKEN_DESCONHECIDO");
    // some da lista e do GET por id
    expect(await (await t.req("GET", "/v1/dispositivos", { token: tk })).json()).toEqual([]);
    expect((await t.req("GET", `/v1/dispositivos/${p.deviceId}`, { token: tk })).status).toBe(404);
    // re-parear o mesmo hwId reativa a linha
    const p2 = await t.parear(tk);
    expect(p2.deviceId).toBe(p.deviceId);
    expect((await t.req("GET", "/v1/device/screens", { token: p2.deviceToken })).status).toBe(200);
  });

  it("isolamento: o usuário B não vê nem mexe no dispositivo de A; o hwId de A não colide com o de B", async () => {
    const t = criarContexto();
    const a = await t.entrar();
    const b = await t.entrar(EMAIL_B);
    const pa = await t.parear(a.accessToken);
    expect(await (await t.req("GET", "/v1/dispositivos", { token: b.accessToken })).json()).toEqual([]);
    expect((await t.req("GET", `/v1/dispositivos/${pa.deviceId}`, { token: b.accessToken })).status).toBe(404);
    expect((await t.req("PATCH", `/v1/dispositivos/${pa.deviceId}`, { token: b.accessToken, corpo: { nome: "meu" } })).status).toBe(404);
    expect((await t.req("DELETE", `/v1/dispositivos/${pa.deviceId}`, { token: b.accessToken })).status).toBe(404);
    const pb = await t.parear(b.accessToken); // mesmo hwId, outra conta
    expect(pb.deviceId).not.toBe(pa.deviceId);
    expect((await t.req("GET", "/v1/device/screens", { token: pa.deviceToken })).status).toBe(200);
  });

  it("PATCH valida intervalos e ordem das telas", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    const { deviceId } = await t.parear(tk);
    const ok = await t.req("PATCH", `/v1/dispositivos/${deviceId}`, { token: tk, corpo: { nome: "Mesa", ordemTelas: ["tarefas", "clima"], intervaloSyncS: 600 } });
    expect(await ok.json()).toMatchObject({ nome: "Mesa", ordemTelas: ["tarefas", "clima"], intervaloSyncS: 600 });
    for (const corpo of [{ intervaloSyncS: 60 }, { intervaloClaudeS: 299 }, { ordemTelas: ["clima", "clima"] }, { ordemTelas: ["x"] }, {}]) {
      expect((await t.req("PATCH", `/v1/dispositivos/${deviceId}`, { token: tk, corpo })).status, JSON.stringify(corpo)).toBe(400);
    }
  });

  it("claim tem limite de 10 por hora por IP", async () => {
    const t = criarContexto();
    const corpo = { codigo: "AAAA-BBBB", hwId: "a4cf12000001", fw: "1" };
    for (let i = 0; i < 10; i++) expect((await t.req("POST", "/v1/device/claim", { corpo })).status).toBe(409);
    const r = await t.req("POST", "/v1/device/claim", { corpo });
    expect(r.status).toBe(429);
    expect((await r.json()).erro.codigo).toBe("LIMITE_REQUISICOES");
    t.avancar(60 * 60_000);
    expect((await t.req("POST", "/v1/device/claim", { corpo })).status).toBe(409);
  });
});
