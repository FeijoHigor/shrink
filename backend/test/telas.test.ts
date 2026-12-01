import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { describe, expect, it } from "vitest";
import { bytesUtf8, telasJson, type TelasJson, type TelaTarefas } from "@shrink/contracts";
import { formatarPrazo, truncarBytes } from "../src/screens/datas.ts";
import { posixDe } from "../src/screens/fuso.ts";
import { criarContexto } from "./ajuda.ts";

const require = createRequire(import.meta.url);
const schemaTelas = JSON.parse(readFileSync(require.resolve("@shrink/contracts/schema/telas.schema.json"), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
(addFormats as unknown as (a: Ajv2020) => void)(ajv);
const validarJs = ajv.compile(schemaTelas);

const sp = { nome: "São Paulo, SP", lat: -23.55, lon: -46.63, tzNome: "America/Sao_Paulo" };

async function preparar() {
  const t = criarContexto();
  const s = await t.entrar();
  const p = await t.parear(s.accessToken);
  const telas = async (etag?: string) => t.req("GET", "/v1/device/screens", { token: p.deviceToken, headers: etag ? { "If-None-Match": etag } : {} });
  const json = async () => (await (await telas()).json()) as TelasJson;
  const tarefasDe = (j: TelasJson) => j.telas.find((x) => x.tipo === "tarefas") as TelaTarefas;
  return { t, tk: s.accessToken, p, telas, json, tarefasDe };
}

function validarContrato(texto: string) {
  const j = JSON.parse(texto);
  expect(telasJson.safeParse(j).error).toBeUndefined();
  expect(validarJs(j), JSON.stringify(validarJs.errors)).toBe(true);
  expect(bytesUtf8(texto)).toBeLessThanOrEqual(6 * 1024);
  return j as TelasJson;
}

describe("BE-4 JSON das telas", () => {
  it("sem localização: valida no schema e traz SEM_LOCALIZACAO", async () => {
    const { telas } = await preparar();
    const r = await telas();
    expect(r.status).toBe(200);
    const j = validarContrato(await r.text());
    expect(j.config).toMatchObject({ tz: "<-03>3", tzNome: "America/Sao_Paulo", ordem: ["clima", "ia", "tarefas"], telaInicial: "clima" });
    expect(j.telas.map((x) => x.id)).toEqual(["clima", "ia", "tarefas"]);
    expect(j.telas[0]).toMatchObject({ erro: { codigo: "SEM_LOCALIZACAO" }, dados: null });
    expect(j.telas[1]).toMatchObject({ provedores: [{ id: "claude", fonte: "dispositivo" }] });
  });

  it("pior caso: 7 tarefas de 80 caracteres acentuados + clima cabem em 6 KB e no schema", async () => {
    const { t, tk, telas } = await preparar();
    await t.req("PUT", "/v1/configuracoes/local", { token: tk, corpo: { ...sp, nome: "São José dos Campos, SP" } });
    for (let i = 0; i < 12; i++) {
      const texto = `${i} ação çãõ é`.padEnd(80, "ã"); // 80 caracteres, bem mais de 80 bytes
      expect(texto.length).toBe(80);
      expect((await t.req("POST", "/v1/tarefas", { token: tk, corpo: { texto, prazo: "2026-11-2" + (i % 9) } })).status).toBe(201);
    }
    const r = await telas();
    const texto = await r.text();
    const j = validarContrato(texto);
    const tar = j.telas.find((x) => x.tipo === "tarefas") as TelaTarefas;
    expect(tar.dados.total).toBe(12);
    expect(tar.dados.itens).toHaveLength(7);
    for (const i of tar.dados.itens) {
      expect(bytesUtf8(i.texto)).toBeLessThanOrEqual(80);
      expect(i.texto.endsWith("…")).toBe(true);
    }
    expect(j.telas[0]).toMatchObject({ erro: null, dados: { local: "São José dos Campos" } });
  });

  it("ETag estável: dois GETs seguidos → 304 sem corpo", async () => {
    const { t, telas } = await preparar();
    const r1 = await telas();
    const etag = r1.headers.get("etag")!;
    expect(etag).toMatch(/^"[0-9a-f]{16}"$/);
    t.avancar(5 * 60_000); // geradoEm muda, o ETag não
    const r2 = await telas(etag);
    expect(r2.status).toBe(304);
    expect(await r2.text()).toBe("");
    expect(r2.headers.get("etag")).toBe(etag);
    expect((await telas(`W/${etag}`)).status).toBe(304);
    expect((await telas(etag.replaceAll('"', ""))).status).toBe(304);
  });

  it("ETag muda logo após editar uma tarefa", async () => {
    const { t, tk, telas } = await preparar();
    const { id } = await (await t.req("POST", "/v1/tarefas", { token: tk, corpo: { texto: "Comprar filamento" } })).json();
    const e1 = (await telas()).headers.get("etag")!;
    expect((await telas(e1)).status).toBe(304);
    await t.req("PATCH", `/v1/tarefas/${id}`, { token: tk, corpo: { texto: "Comprar PETG" } });
    const r = await telas(e1);
    expect(r.status).toBe(200);
    expect(r.headers.get("etag")).not.toBe(e1);
    // marcar como feita tira do painel
    await t.req("PATCH", `/v1/tarefas/${id}`, { token: tk, corpo: { feita: true } });
    const j = (await (await telas()).json()) as TelasJson;
    expect((j.telas[2] as TelaTarefas).dados).toEqual({ total: 0, itens: [] });
  });

  it("ordena: atrasadas, depois prazo, depois ordem manual; prazos em pt-BR", async () => {
    const { t, tk, json, tarefasDe } = await preparar(); // hoje = 2026-11-25 (qua) em SP
    const criar = (texto: string, prazo?: string) => t.req("POST", "/v1/tarefas", { token: tk, corpo: { texto, prazo } });
    await criar("sem prazo 1");
    await criar("semana que vem", "2026-12-05");
    await criar("amanhã", "2026-11-26");
    await criar("atrasada", "2026-11-23");
    await criar("hoje", "2026-11-25");
    await criar("sábado", "2026-11-28");
    await criar("sem prazo 2");
    const itens = tarefasDe(await json()).dados.itens;
    expect(itens.map((i) => [i.texto, i.prazo, i.atrasada])).toEqual([
      ["atrasada", "23/11", true],
      ["hoje", "hoje", false],
      ["amanhã", "amanhã", false],
      ["sábado", "sáb", false],
      ["semana que vem", "05/12", false],
      ["sem prazo 1", null, false],
      ["sem prazo 2", null, false],
    ]);
  });

  it("'hoje' segue o fuso da localização, não o UTC", async () => {
    const { t, tk, json, tarefasDe } = await preparar();
    t.definirAgora("2026-11-26T01:30:00Z"); // 22:30 do dia 25 em SP, 26 em UTC
    const s = await t.entrar();
    await t.req("POST", "/v1/tarefas", { token: s.accessToken, corpo: { texto: "x", prazo: "2026-11-25" } });
    expect(tarefasDe(await json()).dados.itens[0]).toMatchObject({ prazo: "hoje", atrasada: false });
    void tk;
  });

  it("ordem das telas e intervalos vêm do dispositivo", async () => {
    const { t, tk, p, json } = await preparar();
    await t.req("PATCH", `/v1/dispositivos/${p.deviceId}`, { token: tk, corpo: { ordemTelas: ["tarefas", "ia"], intervaloSyncS: 900 } });
    const j = await json();
    expect(j.telas.map((x) => x.id)).toEqual(["tarefas", "ia"]);
    expect(j.config).toMatchObject({ ordem: ["tarefas", "ia"], telaInicial: "tarefas", intervaloSyncS: 900 });
  });

  it("isolamento: o painel de B não recebe as tarefas de A", async () => {
    const { t, tk, json, tarefasDe } = await preparar();
    await t.req("POST", "/v1/tarefas", { token: tk, corpo: { texto: "da Ana" } });
    const b = await t.entrar("bia@exemplo.com");
    const pb = await t.parear(b.accessToken, "bbbbbb000001");
    const jb = (await (await t.req("GET", "/v1/device/screens", { token: pb.deviceToken })).json()) as TelasJson;
    expect(tarefasDe(jb).dados.total).toBe(0);
    expect(tarefasDe(await json()).dados.total).toBe(1);
  });
});

describe("formatação", () => {
  it("formatarPrazo", () => {
    const hoje = "2026-11-25"; // quarta
    expect(formatarPrazo("2026-11-25", hoje)).toBe("hoje");
    expect(formatarPrazo("2026-11-26", hoje)).toBe("amanhã");
    expect(formatarPrazo("2026-11-27", hoje)).toBe("sex");
    expect(formatarPrazo("2026-12-01", hoje)).toBe("ter");
    expect(formatarPrazo("2026-12-02", hoje)).toBe("02/12");
    expect(formatarPrazo("2026-11-24", hoje)).toBe("24/11");
    expect(formatarPrazo("2027-01-01", "2026-12-31")).toBe("amanhã");
  });

  it("truncarBytes não quebra caracteres e põe reticências", () => {
    expect(truncarBytes("curto")).toBe("curto");
    const t = truncarBytes("ã".repeat(80));
    expect(new TextEncoder().encode(t).length).toBeLessThanOrEqual(80);
    expect(t).toBe("ã".repeat(38) + "…");
    expect(truncarBytes("a".repeat(80))).toBe("a".repeat(80));
    expect(truncarBytes("a".repeat(81))).toBe("a".repeat(77) + "…");
  });

  it("posixDe", () => {
    const d = new Date("2026-11-25T12:00:00Z");
    expect(posixDe("America/Sao_Paulo", d)).toBe("<-03>3");
    expect(posixDe("America/Manaus", d)).toBe("<-04>4");
    expect(posixDe("America/Noronha", d)).toBe("<-02>2");
    expect(posixDe("UTC", d)).toBe("UTC0");
    expect(posixDe("Asia/Kolkata", d)).toBe("<+0530>-5:30");
    expect(posixDe("Asia/Tokyo", d)).toBe("<+09>-9");
  });
});
