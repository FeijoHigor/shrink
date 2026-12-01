import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { describe, expect, it } from "vitest";
import { bytesUtf8, LIMITE_TELAS_BYTES, statusDispositivo, telasJson, usageSnapshot } from "../src/index.ts";

const raiz = join(import.meta.dirname, "..");
const ler = (p: string) => JSON.parse(readFileSync(join(raiz, p), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
(addFormats as unknown as (a: Ajv2020) => void)(ajv);
const validarTelasJs = ajv.compile(ler("schema/telas.schema.json"));

const fixturesTelas = readdirSync(join(raiz, "fixtures")).filter((f) => f.startsWith("screens-"));

describe("fixtures das telas", () => {
  it("existem pelo menos 4", () => expect(fixturesTelas.length).toBeGreaterThanOrEqual(4));
  for (const f of fixturesTelas) {
    it(`${f} passa no Zod, no JSON Schema e cabe em 6 KB`, () => {
      const j = ler(`fixtures/${f}`);
      expect(telasJson.safeParse(j).error).toBeUndefined();
      expect(validarTelasJs(j), JSON.stringify(validarTelasJs.errors)).toBe(true);
      expect(bytesUtf8(JSON.stringify(j))).toBeLessThanOrEqual(LIMITE_TELAS_BYTES);
    });
  }

  it("tarefas-cheias tem 7 tarefas de 80 bytes", () => {
    const j = ler("fixtures/screens-tarefas-cheias.json");
    const itens = j.telas.find((t: { tipo: string }) => t.tipo === "tarefas").dados.itens;
    expect(itens).toHaveLength(7);
    for (const i of itens) expect(bytesUtf8(i.texto)).toBe(80);
  });

  it("rejeita texto acima de 80 bytes mesmo com ≤ 80 caracteres", () => {
    const j = ler("fixtures/screens-exemplo.json");
    j.telas[2].dados.itens[0].texto = "ç".repeat(41); // 41 chars, 82 bytes
    expect(telasJson.safeParse(j).success).toBe(false);
  });

  it("rejeita campo desconhecido em qualquer nível", () => {
    const j = ler("fixtures/screens-exemplo.json");
    j.telas[0].dados.agora.extra = 1;
    expect(telasJson.safeParse(j).success).toBe(false);
  });
});

describe("status e UsageSnapshot", () => {
  it("status-ok é válido", () => expect(statusDispositivo.safeParse(ler("fixtures/status-ok.json")).success).toBe(true));
  it("status com sessionKey é rejeitado (topo e aninhado)", () => {
    const s = ler("fixtures/status-ok.json");
    expect(statusDispositivo.safeParse({ ...s, sessionKey: "sk-ant-sid01-x" }).success).toBe(false);
    expect(statusDispositivo.safeParse({ ...s, claude: { ...s.claude, sessionKey: "x" } }).success).toBe(false);
  });
  it("UsageSnapshot estrito", () => {
    const u = { provedor: "claude", atualizadoEm: "2026-11-25T14:00:00Z", status: "ok", janelas: [] };
    expect(usageSnapshot.safeParse(u).success).toBe(true);
    expect(usageSnapshot.safeParse({ ...u, sessionKey: "sk" }).success).toBe(false);
    expect(usageSnapshot.safeParse({ ...u, janelas: [{ id: "a", nome: "b", percentual: 1, resetaEm: null, cookie: "x" }] }).success).toBe(false);
  });
});
