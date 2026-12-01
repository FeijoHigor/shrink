import { describe, expect, it } from "vitest";
import { iconeClima, type TelaClima, type TelasJson } from "@shrink/contracts";
import { CODIGOS_WMO, TABELA_WMO, wmo } from "../src/weather/wmo.ts";
import { formatarClima } from "../src/weather/servico.ts";
import { criarContexto, previsaoFalsa } from "./ajuda.ts";

const sp = { nome: "São Paulo, SP", lat: -23.55, lon: -46.63, tzNome: "America/Sao_Paulo" };

async function preparar() {
  const t = criarContexto();
  const s = await t.entrar();
  const p = await t.parear(s.accessToken);
  await t.req("PUT", "/v1/configuracoes/local", { token: s.accessToken, corpo: sp });
  const clima = async () => {
    const j = (await (await t.req("GET", "/v1/device/screens", { token: p.deviceToken })).json()) as TelasJson;
    return j.telas.find((x) => x.tipo === "clima") as TelaClima;
  };
  return { t, tk: s.accessToken, clima };
}

describe("BE-5 WMO → ícone", () => {
  // Todos os códigos WMO que o Open-Meteo documenta.
  const DOCUMENTADOS = [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99];

  it("cobre todos os códigos documentados, cada um com ícone do conjunto fechado e condição", () => {
    expect([...CODIGOS_WMO].sort((a, b) => a - b)).toEqual(DOCUMENTADOS);
    for (const c of DOCUMENTADOS) {
      const dia = wmo(c, true);
      const noite = wmo(c, false);
      expect(iconeClima.safeParse(dia.icone).success, `código ${c}`).toBe(true);
      expect(iconeClima.safeParse(noite.icone).success).toBe(true);
      expect(dia.icone).not.toBe("desconhecido");
      expect(dia.condicao.length).toBeGreaterThan(0);
      expect(new TextEncoder().encode(dia.condicao).length).toBeLessThanOrEqual(80);
    }
  });

  it("mapeia grupos corretamente", () => {
    const esperado: Record<number, string> = {
      0: "sol", 1: "sol", 2: "nublado_parcial", 3: "nublado", 45: "neblina", 48: "neblina",
      51: "garoa", 53: "garoa", 55: "garoa", 56: "garoa", 57: "garoa",
      61: "chuva", 63: "chuva", 65: "chuva_forte", 66: "chuva", 67: "chuva_forte",
      71: "neve", 73: "neve", 75: "neve", 77: "neve", 80: "chuva", 81: "chuva", 82: "chuva_forte",
      85: "neve", 86: "neve", 95: "tempestade", 96: "tempestade", 99: "tempestade",
    };
    for (const [c, icone] of Object.entries(esperado)) expect(TABELA_WMO[Number(c)]!.icone, `código ${c}`).toBe(icone);
  });

  it("sol vira lua à noite; o resto não muda", () => {
    expect(wmo(0, false).icone).toBe("lua");
    expect(wmo(1, false).icone).toBe("lua");
    expect(wmo(3, false).icone).toBe("nublado");
  });

  it("código desconhecido ou nulo → desconhecido", () => {
    expect(wmo(42).icone).toBe("desconhecido");
    expect(wmo(null).icone).toBe("desconhecido");
  });
});

describe("BE-5 clima e cache", () => {
  it("formata a tela: temperaturas, próximas 4 horas múltiplas de 3 no fuso local, resumo", async () => {
    const { clima } = await preparar(); // agora = 14:05 em SP
    const c = await clima();
    expect(c.erro).toBeNull();
    expect(c.atualizadoEm).toBe("2026-11-25T17:05:00Z");
    expect(c.dados).toMatchObject({
      local: "São Paulo",
      agora: { temp: "24°", sensacao: "25°", icone: "nublado_parcial", condicao: "Parcialmente nublado" },
      hoje: { min: "18°", max: "27°", chuva: "60%", resumo: "Chuva fraca à tarde" },
    });
    expect(c.dados!.horas.map((h) => h.h)).toEqual(["15h", "18h", "21h", "00h"]);
    expect(c.dados!.horas[0]).toMatchObject({ icone: "chuva", chuva: "60%" });
    expect(c.dados!.horas[2]!.icone).toBe("nublado_parcial");
  });

  it("à noite, céu limpo vira lua", () => {
    const b = previsaoFalsa("2026-11-25", 0);
    b.current.is_day = 0;
    expect(formatarClima(b, new Date("2026-11-25T17:05:00Z"), "America/Sao_Paulo").agora.icone).toBe("lua");
  });

  it("cache de 30 min por localização", async () => {
    const { t, clima } = await preparar();
    await clima();
    await clima();
    expect(t.clima.chamadas).toBe(1);
    t.avancar(29 * 60_000);
    await clima();
    expect(t.clima.chamadas).toBe(1);
    t.avancar(2 * 60_000);
    const c = await clima();
    expect(t.clima.chamadas).toBe(2);
    expect(c.atualizadoEm).toBe("2026-11-25T17:36:00Z");
  });

  it("Open-Meteo fora: serve o cache vencido até 24 h, depois a tela vem com erro", async () => {
    const { t, clima } = await preparar();
    await clima();
    t.clima.falhar = true;
    t.avancar(3 * 60 * 60_000);
    const vencido = await clima();
    expect(vencido.erro).toBeNull();
    expect(vencido.atualizadoEm).toBe("2026-11-25T17:05:00Z"); // idade visível no painel
    t.avancar(21 * 60 * 60_000 + 60_000); // > 24 h
    const sem = await clima();
    expect(sem.dados).toBeNull();
    expect(sem.erro?.codigo).toBe("CLIMA_INDISPONIVEL");
    t.clima.falhar = false;
    t.avancar(6 * 60_000); // passa a espera após falha
    expect((await clima()).erro).toBeNull();
  });

  it("não martela o Open-Meteo depois de uma falha (espera 5 min)", async () => {
    const { t, clima } = await preparar();
    t.clima.falhar = true;
    await clima();
    await clima();
    await clima();
    expect(t.clima.chamadas).toBe(1);
  });

  it("mudar a localização invalida o cache e muda o local", async () => {
    const { t, tk, clima } = await preparar();
    await clima();
    await t.req("PUT", "/v1/configuracoes/local", { token: tk, corpo: { nome: "Curitiba, PR", lat: -25.43, lon: -49.27, tzNome: "America/Sao_Paulo" } });
    const c = await clima();
    expect(c.dados?.local).toBe("Curitiba");
    expect(t.clima.chamadas).toBe(2);
    // voltar a SP também busca de novo (o cache antigo foi invalidado)
    await t.req("PUT", "/v1/configuracoes/local", { token: tk, corpo: sp });
    await clima();
    expect(t.clima.chamadas).toBe(3);
  });
});
