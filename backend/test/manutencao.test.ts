import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it, vi } from "vitest";
import { criarApp } from "../src/app.ts";
import { fazerBackup, limparTarefasApagadas } from "../src/manutencao.ts";
import { criarContexto } from "./ajuda.ts";

describe("BE-8 manutenção", () => {
  it("backup diário do SQLite, rotacionado em 7 arquivos", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    await t.req("POST", "/v1/tarefas", { token: s.accessToken, corpo: { texto: "no backup" } });
    const pasta = mkdtempSync(join(tmpdir(), "shrink-bkp-"));
    try {
      for (let i = 1; i <= 8; i++) writeFileSync(join(pasta, `shrink-2026-10-0${i}.db`), "");
      const arq = await fazerBackup(t.deps, pasta);
      expect(arq).toMatch(/shrink-2026-11-25\.db$/);
      const arquivos = readdirSync(pasta).sort();
      expect(arquivos).toHaveLength(7);
      expect(arquivos.at(-1)).toBe("shrink-2026-11-25.db");
      const copia = new Database(arq, { readonly: true });
      expect(copia.prepare("SELECT texto FROM tarefas").get()).toEqual({ texto: "no backup" });
      copia.close();
    } finally {
      rmSync(pasta, { recursive: true, force: true });
      expect(existsSync(pasta)).toBe(false);
    }
  });

  it("apaga de vez tarefas em soft delete há mais de 30 dias", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    const { id } = await (await t.req("POST", "/v1/tarefas", { token: s.accessToken, corpo: { texto: "x" } })).json();
    await t.req("DELETE", `/v1/tarefas/${id}`, { token: s.accessToken });
    t.avancar(29 * 86_400_000);
    expect(limparTarefasApagadas(t.deps)).toBe(0);
    t.avancar(2 * 86_400_000);
    expect(limparTarefasApagadas(t.deps)).toBe(1);
  });

  it("o log de requisições não inclui corpo (auth e device)", async () => {
    const t = criarContexto();
    const linhas: string[] = [];
    const spy = vi.spyOn(console, "log").mockImplementation((...a: unknown[]) => void linhas.push(a.join(" ")));
    const app = criarApp(t.deps, { log: true }); // o logger captura console.log na criação
    try {
      await app.request("/v1/auth/codigo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "segredo@exemplo.com" }) });
      await app.request("/v1/device/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codigo: "SEGR-EDO9", hwId: "abcdef", fw: "1" }) });
    } finally {
      spy.mockRestore();
    }
    expect(linhas.length).toBeGreaterThan(0);
    expect(linhas.join("\n")).not.toMatch(/segredo|SEGR/);
  });
});
