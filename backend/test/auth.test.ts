import { describe, expect, it } from "vitest";
import { EMAIL_A, criarContexto } from "./ajuda.ts";

describe("BE-1 auth", () => {
  it("e-mail fora de ALLOWED_EMAILS recebe a mesma resposta, mas nenhum código", async () => {
    const t = criarContexto();
    const ok = await t.req("POST", "/v1/auth/codigo", { corpo: { email: EMAIL_A } });
    const fora = await t.req("POST", "/v1/auth/codigo", { corpo: { email: "intruso@exemplo.com" } });
    expect(ok.status).toBe(204);
    expect(fora.status).toBe(204);
    expect(await ok.text()).toBe(await fora.text());
    expect(t.mailer.enviados.has(EMAIL_A)).toBe(true);
    expect(t.mailer.enviados.has("intruso@exemplo.com")).toBe(false);
  });

  it("e-mail é normalizado (maiúsculas, espaços)", async () => {
    const t = criarContexto();
    await t.req("POST", "/v1/auth/codigo", { corpo: { email: "  BIA@Exemplo.com " } });
    expect(t.mailer.enviados.has("bia@exemplo.com")).toBe(true);
  });

  it("verifica o código e devolve accessToken, refreshToken e usuário", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    expect(s.usuario.email).toBe(EMAIL_A);
    expect(s.usuario.id).toMatch(/^usr_[0-9A-Z]{26}$/);
    const r = await t.req("GET", "/v1/tarefas", { token: s.accessToken });
    expect(r.status).toBe(200);
  });

  it("5 códigos errados invalidam o código, mesmo o certo depois", async () => {
    const t = criarContexto();
    await t.req("POST", "/v1/auth/codigo", { corpo: { email: EMAIL_A } });
    const certo = t.mailer.enviados.get(EMAIL_A)!;
    const errado = certo === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) {
      const r = await t.req("POST", "/v1/auth/verificar", { corpo: { email: EMAIL_A, codigo: errado } });
      expect(r.status).toBe(401);
    }
    const r = await t.req("POST", "/v1/auth/verificar", { corpo: { email: EMAIL_A, codigo: certo } });
    expect(r.status).toBe(401);
    expect((await r.json()).erro.codigo).toBe("CODIGO_INVALIDO");
  });

  it("código vale 10 min e é de uso único", async () => {
    const t = criarContexto();
    await t.req("POST", "/v1/auth/codigo", { corpo: { email: EMAIL_A } });
    const codigo = t.mailer.enviados.get(EMAIL_A)!;
    t.avancar(10 * 60_000 + 1000);
    expect((await t.req("POST", "/v1/auth/verificar", { corpo: { email: EMAIL_A, codigo } })).status).toBe(401);

    await t.req("POST", "/v1/auth/codigo", { corpo: { email: EMAIL_A } });
    const novo = t.mailer.enviados.get(EMAIL_A)!;
    expect((await t.req("POST", "/v1/auth/verificar", { corpo: { email: EMAIL_A, codigo: novo } })).status).toBe(200);
    expect((await t.req("POST", "/v1/auth/verificar", { corpo: { email: EMAIL_A, codigo: novo } })).status).toBe(401);
  });

  it("um código novo invalida o anterior", async () => {
    const t = criarContexto();
    await t.req("POST", "/v1/auth/codigo", { corpo: { email: EMAIL_A } });
    const velho = t.mailer.enviados.get(EMAIL_A)!;
    await t.req("POST", "/v1/auth/codigo", { corpo: { email: EMAIL_A } });
    const novo = t.mailer.enviados.get(EMAIL_A)!;
    if (velho !== novo) expect((await t.req("POST", "/v1/auth/verificar", { corpo: { email: EMAIL_A, codigo: velho } })).status).toBe(401);
    expect((await t.req("POST", "/v1/auth/verificar", { corpo: { email: EMAIL_A, codigo: novo } })).status).toBe(200);
  });

  it("accessToken expira em 15 min", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    t.avancar(14 * 60_000);
    expect((await t.req("GET", "/v1/tarefas", { token: s.accessToken })).status).toBe(200);
    t.avancar(61_000);
    const r = await t.req("GET", "/v1/tarefas", { token: s.accessToken });
    expect(r.status).toBe(401);
    expect((await r.json()).erro.codigo).toBe("TOKEN_INVALIDO");
  });

  it("rejeita JWT assinado com outro segredo e requisição sem token", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    const [h, p] = s.accessToken.split(".");
    expect((await t.req("GET", "/v1/tarefas", { token: `${h}.${p}.assinaturafalsa` })).status).toBe(401);
    const sem = await t.req("GET", "/v1/tarefas");
    expect(sem.status).toBe(401);
    expect((await sem.json()).erro.codigo).toBe("NAO_AUTENTICADO");
  });

  it("renovar rotaciona: o refresh anterior deixa de valer", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    const r1 = await t.req("POST", "/v1/auth/renovar", { corpo: { refreshToken: s.refreshToken } });
    expect(r1.status).toBe(200);
    const n1 = await r1.json();
    expect(n1.refreshToken).not.toBe(s.refreshToken);
    const r2 = await t.req("POST", "/v1/auth/renovar", { corpo: { refreshToken: n1.refreshToken } });
    expect(r2.status).toBe(200);
  });

  it("reuso de refresh substituído revoga a família inteira (detecção de roubo)", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    const n1 = await (await t.req("POST", "/v1/auth/renovar", { corpo: { refreshToken: s.refreshToken } })).json();
    const n2 = await (await t.req("POST", "/v1/auth/renovar", { corpo: { refreshToken: n1.refreshToken } })).json();
    // o ladrão reusa o primeiro
    const reuso = await t.req("POST", "/v1/auth/renovar", { corpo: { refreshToken: s.refreshToken } });
    expect(reuso.status).toBe(401);
    expect((await reuso.json()).erro.codigo).toBe("REFRESH_INVALIDO");
    // e o legítimo mais recente também morre
    expect((await t.req("POST", "/v1/auth/renovar", { corpo: { refreshToken: n2.refreshToken } })).status).toBe(401);
  });

  it("outra sessão do mesmo usuário não é afetada pelo reuso", async () => {
    const t = criarContexto();
    const celular = await t.entrar();
    const tablet = await t.entrar();
    await t.req("POST", "/v1/auth/renovar", { corpo: { refreshToken: celular.refreshToken } });
    await t.req("POST", "/v1/auth/renovar", { corpo: { refreshToken: celular.refreshToken } });
    expect((await t.req("POST", "/v1/auth/renovar", { corpo: { refreshToken: tablet.refreshToken } })).status).toBe(200);
  });

  it("refresh expira em 60 dias", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    t.avancar(60 * 86_400_000 + 1000);
    expect((await t.req("POST", "/v1/auth/renovar", { corpo: { refreshToken: s.refreshToken } })).status).toBe(401);
  });

  it("sair revoga o refresh token", async () => {
    const t = criarContexto();
    const s = await t.entrar();
    expect((await t.req("POST", "/v1/auth/sair", { corpo: { refreshToken: s.refreshToken } })).status).toBe(204);
    expect((await t.req("POST", "/v1/auth/renovar", { corpo: { refreshToken: s.refreshToken } })).status).toBe(401);
  });

  it("corpo inválido responde 400 no formato {erro}", async () => {
    const t = criarContexto();
    const r = await t.req("POST", "/v1/auth/verificar", { corpo: { email: EMAIL_A, codigo: "12" } });
    expect(r.status).toBe(400);
    expect((await r.json()).erro.codigo).toBe("VALIDACAO");
    const r2 = await t.req("POST", "/v1/auth/codigo", { corpo: "{nao é json" });
    expect(r2.status).toBe(400);
    expect((await r2.json()).erro).toBeDefined();
  });
});
