import { describe, expect, it } from "vitest";
import { EMAIL_B, criarContexto } from "./ajuda.ts";

describe("BE-2 tarefas", () => {
  it("CRUD completo", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    const c = await t.req("POST", "/v1/tarefas", { token: tk, corpo: { texto: "Comprar filamento", prazo: "2026-11-26" } });
    expect(c.status).toBe(201);
    const tarefa = await c.json();
    expect(tarefa).toMatchObject({ texto: "Comprar filamento", prazo: "2026-11-26", feita: false, ordem: 0 });
    expect(tarefa.id).toMatch(/^t_/);

    const p = await t.req("PATCH", `/v1/tarefas/${tarefa.id}`, { token: tk, corpo: { texto: "Comprar PETG", prazo: null } });
    expect(await p.json()).toMatchObject({ texto: "Comprar PETG", prazo: null });

    await t.req("PATCH", `/v1/tarefas/${tarefa.id}`, { token: tk, corpo: { feita: true } });
    expect(await (await t.req("GET", "/v1/tarefas", { token: tk })).json()).toHaveLength(0);
    expect(await (await t.req("GET", "/v1/tarefas?incluirFeitas=true", { token: tk })).json()).toHaveLength(1);
    expect(await (await t.req("GET", "/v1/tarefas?incluirFeitas=false", { token: tk })).json()).toHaveLength(0);

    expect((await t.req("DELETE", `/v1/tarefas/${tarefa.id}`, { token: tk })).status).toBe(204);
    expect(await (await t.req("GET", "/v1/tarefas?incluirFeitas=true", { token: tk })).json()).toHaveLength(0);
    expect((await t.req("PATCH", `/v1/tarefas/${tarefa.id}`, { token: tk, corpo: { feita: false } })).status).toBe(404);
  });

  it("concluídas somem do app depois de 7 dias", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    const { id } = await (await t.req("POST", "/v1/tarefas", { token: tk, corpo: { texto: "x" } })).json();
    await t.req("PATCH", `/v1/tarefas/${id}`, { token: tk, corpo: { feita: true } });
    t.avancar(8 * 86_400_000);
    const s = await t.entrar(); // o access token antigo já expirou
    expect(await (await t.req("GET", "/v1/tarefas?incluirFeitas=true", { token: s.accessToken })).json()).toHaveLength(0);
  });

  it("valida com Zod: texto 1–80, prazo YYYY-MM-DD, sem campos extras", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    const casos = [
      { texto: "" },
      { texto: "   " },
      { texto: "a".repeat(81) },
      { texto: "ok", prazo: "26/11/2026" },
      { texto: "ok", prazo: "2026-02-30" },
      { texto: "ok", extra: 1 },
      {},
    ];
    for (const corpo of casos) {
      const r = await t.req("POST", "/v1/tarefas", { token: tk, corpo });
      expect(r.status, JSON.stringify(corpo)).toBe(400);
      expect((await r.json()).erro.codigo).toBe("VALIDACAO");
    }
    expect((await t.req("POST", "/v1/tarefas", { token: tk, corpo: { texto: "ç".repeat(80) } })).status).toBe(201);
    const { id } = await (await t.req("POST", "/v1/tarefas", { token: tk, corpo: { texto: "ok" } })).json();
    expect((await t.req("PATCH", `/v1/tarefas/${id}`, { token: tk, corpo: {} })).status).toBe(400);
    expect((await t.req("GET", "/v1/tarefas?incluirFeitas=talvez", { token: tk })).status).toBe(400);
  });

  it("reordena com PUT /tarefas/ordem", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    const ids: string[] = [];
    for (const texto of ["a", "b", "c"]) ids.push((await (await t.req("POST", "/v1/tarefas", { token: tk, corpo: { texto } })).json()).id);
    expect((await t.req("PUT", "/v1/tarefas/ordem", { token: tk, corpo: { ids: [ids[2], ids[0], ids[1]] } })).status).toBe(204);
    const lista = await (await t.req("GET", "/v1/tarefas", { token: tk })).json();
    expect(lista.map((x: { texto: string }) => x.texto)).toEqual(["c", "a", "b"]);
    expect((await t.req("PUT", "/v1/tarefas/ordem", { token: tk, corpo: { ids: [ids[0], ids[0]] } })).status).toBe(400);
  });

  it("isolamento: um usuário não lê nem altera tarefas do outro", async () => {
    const t = criarContexto();
    const a = await t.entrar();
    const b = await t.entrar(EMAIL_B);
    const { id } = await (await t.req("POST", "/v1/tarefas", { token: a.accessToken, corpo: { texto: "segredo da Ana" } })).json();

    expect(await (await t.req("GET", "/v1/tarefas?incluirFeitas=true", { token: b.accessToken })).json()).toEqual([]);
    for (const [m, corpo] of [["PATCH", { feita: true }], ["DELETE", undefined]] as const) {
      const r = await t.req(m, `/v1/tarefas/${id}`, { token: b.accessToken, corpo });
      expect(r.status).toBe(404);
      expect((await r.json()).erro.codigo).toBe("TAREFA_NAO_ENCONTRADA");
    }
    expect((await t.req("PUT", "/v1/tarefas/ordem", { token: b.accessToken, corpo: { ids: [id] } })).status).toBe(404);
    const daAna = await (await t.req("GET", "/v1/tarefas", { token: a.accessToken })).json();
    expect(daAna).toHaveLength(1);
    expect(daAna[0]).toMatchObject({ texto: "segredo da Ana", feita: false });
  });
});

describe("BE-2 configurações", () => {
  const sp = { nome: "São Paulo, SP", lat: -23.55, lon: -46.63, tzNome: "America/Sao_Paulo" };

  it("começa sem localização e grava a nova", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    expect(await (await t.req("GET", "/v1/configuracoes", { token: tk })).json()).toEqual({ local: null, unidades: "metrico" });
    const r = await t.req("PUT", "/v1/configuracoes/local", { token: tk, corpo: sp });
    expect(r.status).toBe(200);
    expect((await r.json()).local).toEqual(sp);
  });

  it("valida lat/lon/tz", async () => {
    const t = criarContexto();
    const { accessToken: tk } = await t.entrar();
    for (const corpo of [{ ...sp, lat: 91 }, { ...sp, lon: -181 }, { ...sp, tzNome: "Marte/Olympus" }, { ...sp, nome: "" }, { ...sp, x: 1 }]) {
      expect((await t.req("PUT", "/v1/configuracoes/local", { token: tk, corpo })).status, JSON.stringify(corpo)).toBe(400);
    }
  });

  it("isolamento: a localização de um não aparece para o outro", async () => {
    const t = criarContexto();
    const a = await t.entrar();
    const b = await t.entrar(EMAIL_B);
    await t.req("PUT", "/v1/configuracoes/local", { token: a.accessToken, corpo: sp });
    expect((await (await t.req("GET", "/v1/configuracoes", { token: b.accessToken })).json()).local).toBeNull();
  });
});
