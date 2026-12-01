import { describe, expect, it } from "vitest";
import {
  codigoPareamentoResp,
  configuracoes,
  criarCliente,
  dispositivo,
  FalhaApi,
  provedor,
  respostaTokens,
  tarefa,
  usuario,
  type OpcoesCliente,
} from "@shrink/contracts";
import { EMAIL_A, criarContexto } from "./ajuda.ts";

const BASE = "http://shrink.test/v1";

/** Cliente contra o criarApp() do contexto, com uma "sessão" em memória como o app teria no SecureStore. */
function montar(t: ReturnType<typeof criarContexto>, extra: Partial<OpcoesCliente> = {}) {
  const sessao = { accessToken: null as string | null, refreshToken: null as string | null };
  const chamadas: string[] = [];
  let renovacoes = 0;
  const cliente = criarCliente({
    baseUrl: `${BASE}/`,
    fetch: (url, init) => {
      chamadas.push(`${init.method} ${url.slice(BASE.length)}`);
      return t.app.request(url, init);
    },
    accessToken: () => sessao.accessToken,
    renovar: async () => {
      renovacoes++;
      if (!sessao.refreshToken) return null;
      const novos = await cliente.auth.renovar(sessao.refreshToken);
      sessao.accessToken = novos.accessToken;
      sessao.refreshToken = novos.refreshToken;
      return novos.accessToken;
    },
    ...extra,
  });
  const entrar = async (email = EMAIL_A) => {
    await cliente.auth.pedirCodigo(email);
    const tokens = await cliente.auth.verificar({ email, codigo: t.mailer.enviados.get(email)! });
    sessao.accessToken = tokens.accessToken;
    sessao.refreshToken = tokens.refreshToken;
    return tokens;
  };
  return { cliente, sessao, chamadas, entrar, renovacoes: () => renovacoes };
}

const falhaDe = async (p: Promise<unknown>): Promise<FalhaApi> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(FalhaApi);
    return e as FalhaApi;
  }
  throw new Error("era para falhar");
};

describe("cliente tipado (packages/contracts/src/cliente.ts)", () => {
  it("fluxo do app: login, /eu, configurações, tarefas, dispositivos e provedores, com respostas no formato dos schemas", async () => {
    const t = criarContexto();
    const { cliente, entrar } = montar(t);

    const tokens = respostaTokens.parse(await entrar());
    expect(usuario.parse(await cliente.eu())).toEqual(tokens.usuario);

    const cfg = configuracoes.parse(
      await cliente.configuracoes.definirLocal({ nome: "São Paulo, SP", lat: -23.55, lon: -46.63, tzNome: "America/Sao_Paulo" }),
    );
    expect(cfg.local?.nome).toBe("São Paulo, SP");
    expect(configuracoes.parse(await cliente.configuracoes.obter())).toEqual(cfg);

    const a = tarefa.parse(await cliente.tarefas.criar({ texto: "  Comprar filamento ", prazo: "2026-11-26" }));
    const b = tarefa.parse(await cliente.tarefas.criar({ texto: "Imprimir case" }));
    expect(a.texto).toBe("Comprar filamento");
    await cliente.tarefas.ordenar([b.id, a.id]);
    expect((await cliente.tarefas.listar()).map((x) => x.id)).toEqual([b.id, a.id]);
    const feita = await cliente.tarefas.editar(a.id, { feita: true });
    expect(feita.feita).toBe(true);
    expect((await cliente.tarefas.listar()).map((x) => x.id)).toEqual([b.id]);
    expect((await cliente.tarefas.listar({ incluirFeitas: true })).length).toBe(2);
    expect(await cliente.tarefas.apagar(b.id)).toBeUndefined();

    const cod = codigoPareamentoResp.parse(await cliente.dispositivos.gerarCodigo());
    const claim = await t.req("POST", "/v1/device/claim", { corpo: { codigo: cod.codigo, hwId: "a4cf12000009", fw: "0.1.0" } });
    const { deviceId } = await claim.json();
    const lista = await cliente.dispositivos.listar();
    expect(lista.map((d) => dispositivo.parse(d).id)).toEqual([deviceId]);
    const editado = dispositivo.parse(await cliente.dispositivos.editar(deviceId, { nome: "Mesa", intervaloSyncS: 300 }));
    expect(editado.nome).toBe("Mesa");
    expect((await cliente.dispositivos.obter(deviceId)).intervaloSyncS).toBe(300);
    await cliente.dispositivos.remover(deviceId);
    expect(await cliente.dispositivos.listar()).toEqual([]);

    const provs = await cliente.provedores.listar();
    expect(provs.map((p) => provedor.parse(p).id)).toEqual(["claude"]);
    const mudado = await cliente.provedores.editar("claude", { ondeRoda: "app" });
    expect(mudado.ondeRoda).toBe("app");

    await cliente.auth.sair(tokens.refreshToken);
    expect((await falhaDe(cliente.auth.renovar(tokens.refreshToken))).codigo).toBe("REFRESH_INVALIDO");
  });

  it("erros chegam como FalhaApi {status, codigo, mensagem}", async () => {
    const t = criarContexto();
    const { cliente, entrar } = montar(t);
    await entrar();
    const nf = await falhaDe(cliente.tarefas.editar("t_naoexiste", { feita: true }));
    expect(nf.status).toBe(404);
    expect(nf.codigo).toBe("TAREFA_NAO_ENCONTRADA");
    expect(nf.mensagem).toBe("Tarefa não encontrada");

    const val = await falhaDe(cliente.tarefas.criar({ texto: "" }));
    expect([val.status, val.codigo]).toEqual([400, "VALIDACAO"]);

    // sessionKey no corpo do uso → 400 (BE-7), mesmo passando pelo cliente.
    const snap = { provedor: "claude", status: "ok", sessionKey: "sk-ant-sid01-x" } as never;
    expect((await falhaDe(cliente.uso.enviar(snap))).status).toBe(400);
  });

  it("corpo que não é {erro} (ou 2xx sem JSON) vira ERRO_HTTP, e falha de rede vira REDE (status 0)", async () => {
    const html = criarCliente({ baseUrl: BASE, fetch: () => new Response("<html>502</html>", { status: 502 }) });
    const e1 = await falhaDe(html.eu());
    expect([e1.status, e1.codigo]).toEqual([502, "ERRO_HTTP"]);

    const portal = criarCliente({ baseUrl: BASE, fetch: () => new Response("<html>login do Wi-Fi</html>", { status: 200 }) });
    const e3 = await falhaDe(portal.eu());
    expect([e3.status, e3.codigo]).toEqual([200, "ERRO_HTTP"]);

    const offline = criarCliente({
      baseUrl: BASE,
      fetch: () => {
        throw new TypeError("Network request failed");
      },
    });
    const e2 = await falhaDe(offline.tarefas.listar());
    expect([e2.status, e2.codigo, e2.mensagem]).toEqual([0, "REDE", "Network request failed"]);
  });

  it("429 LIMITE_REQUISICOES no /auth/codigo chega tipado", async () => {
    const t = criarContexto();
    const { cliente } = montar(t);
    for (let i = 0; i < 5; i++) await cliente.auth.pedirCodigo("qualquer@exemplo.com");
    const e = await falhaDe(cliente.auth.pedirCodigo("qualquer@exemplo.com"));
    expect([e.status, e.codigo]).toEqual([429, "LIMITE_REQUISICOES"]);
  });

  it("401 TOKEN_INVALIDO renova sozinho, com uma única renovação para chamadas simultâneas", async () => {
    const t = criarContexto();
    const m = montar(t);
    await m.entrar();
    await m.cliente.tarefas.criar({ texto: "uma" });
    const accessVelho = m.sessao.accessToken;

    t.avancar(16 * 60_000); // access token de 15 min vencido
    const [eu, lista, cfg] = await Promise.all([m.cliente.eu(), m.cliente.tarefas.listar(), m.cliente.configuracoes.obter()]);
    expect(eu.email).toBe(EMAIL_A);
    expect(lista).toHaveLength(1);
    expect(cfg.local).toBeNull();
    expect(m.renovacoes()).toBe(1);
    expect(m.chamadas.filter((c) => c === "POST /auth/renovar")).toHaveLength(1);
    expect(m.sessao.accessToken).not.toBe(accessVelho);

    // Se duas renovações tivessem saído com o mesmo refresh, o backend veria reuso e
    // derrubaria a família. Renovar de novo mais tarde prova que a sessão continua viva.
    t.avancar(16 * 60_000);
    expect((await m.cliente.eu()).email).toBe(EMAIL_A);
    expect(m.renovacoes()).toBe(2);
  });

  it("chamada que recebe 401 depois que outra já renovou usa o token novo sem renovar de novo", async () => {
    const t = criarContexto();
    const m = montar(t);
    await m.entrar();
    t.avancar(16 * 60_000);
    // Primeira chamada renova; a segunda é montada com o token velho, mas o 401 dela
    // chega quando accessToken() já devolve o novo.
    let segurar!: () => void;
    const barreira = new Promise<void>((r) => (segurar = r));
    const lento = criarCliente({
      baseUrl: BASE,
      accessToken: () => m.sessao.accessToken,
      renovar: async () => {
        throw new Error("não devia renovar");
      },
      fetch: async (url, init) => {
        const r = await t.app.request(url, init);
        if (r.status === 401) await barreira;
        return r;
      },
    });
    const pendente = lento.eu();
    await m.cliente.eu(); // renova pelo outro cliente
    expect(m.renovacoes()).toBe(1);
    segurar();
    expect((await pendente).email).toBe(EMAIL_A);
  });

  it("renovar() devolvendo null repassa o 401 original, sem laço", async () => {
    const t = criarContexto();
    const m = montar(t);
    await m.entrar();
    m.sessao.refreshToken = null; // sem sessão para renovar
    t.avancar(16 * 60_000);
    const e = await falhaDe(m.cliente.tarefas.listar());
    expect([e.status, e.codigo]).toEqual([401, "TOKEN_INVALIDO"]);
    expect(m.renovacoes()).toBe(1);
    expect(m.chamadas.filter((c) => c === "GET /tarefas")).toHaveLength(1);
  });

  it("renovar() que falha (refresh revogado) faz a chamada falhar com o erro da renovação", async () => {
    const t = criarContexto();
    const m = montar(t);
    const tokens = await m.entrar();
    await m.cliente.auth.sair(tokens.refreshToken);
    t.avancar(16 * 60_000);
    const e = await falhaDe(m.cliente.eu());
    expect([e.status, e.codigo]).toEqual([401, "REFRESH_INVALIDO"]);
    expect(m.renovacoes()).toBe(1);
  });

  it("não renova em outros 401 nem nas rotas /auth/*", async () => {
    const t = criarContexto();
    const m = montar(t);
    const sem = await falhaDe(m.cliente.eu()); // sem token
    expect(sem.codigo).toBe("NAO_AUTENTICADO");
    await m.cliente.auth.pedirCodigo(EMAIL_A);
    const errado = await falhaDe(m.cliente.auth.verificar({ email: EMAIL_A, codigo: "000000" }));
    expect(errado.codigo).toBe("CODIGO_INVALIDO");
    expect(m.renovacoes()).toBe(0);
  });
});
