/**
 * Exercita a sessão do app (src/sessao/nucleo.ts) e o cliente tipado contra o backend local,
 * sem celular: login, boot com o refresh guardado, renovações simultâneas, CRUD de tarefas,
 * troca de cidade e sair. Uso (backend rodando com `npm run dev`):
 *
 *   npm run testar-sessao -w @shrink/app -- voce@exemplo.com
 *
 * O código de login sai do CLI do backend (`npm run -s cli -- login-code <email>`).
 */
import { execFileSync } from "node:child_process";
import { strict as assert } from "node:assert";
import type { SessaoGuardada } from "../src/sessao/armazenamento.ts";
import { criarSessao, type Armazenamento } from "../src/sessao/nucleo.ts";

const email = process.argv[2] ?? "teste@shrink.test";
const baseUrl = process.env.API_URL ?? "http://localhost:3000/v1";
const raiz = new URL("../../", import.meta.url).pathname;

function memoria(): Armazenamento & { valor: SessaoGuardada | null } {
  return {
    valor: null,
    async lerSessao() {
      return this.valor;
    },
    async gravarSessao(s) {
      this.valor = s;
    },
    async apagarSessao() {
      this.valor = null;
    },
  };
}

const codigoLogin = () =>
  execFileSync("npm", ["run", "-s", "cli", "--", "login-code", email], { cwd: raiz, encoding: "utf8" }).trim().split("\n").pop()!.trim();

const passo = (s: string) => console.log(`✓ ${s}`);

const disco = memoria();
const s1 = criarSessao({ baseUrl, armazenamento: disco });
await s1.iniciar();
assert.equal(s1.obterEstado().fase, "deslogado");

await s1.pedirCodigo(email);
const codigo = codigoLogin();
assert.match(codigo, /^\d{6}$/, `código inesperado do CLI: ${codigo}`);
try {
  await s1.entrar(email, codigo === "000000" ? "111111" : "000000");
  assert.fail("código errado deveria falhar");
} catch (e) {
  // `name`, não instanceof: o tsx carrega src/ (CJS) e este script (ESM) com cópias distintas do pacote.
  assert.ok((e as Error).name === "FalhaApi" && (e as { codigo?: string }).codigo === "CODIGO_INVALIDO", String(e));
}
await s1.entrar(email, codigo);
assert.equal(s1.obterEstado().fase, "logado");
assert.ok(disco.valor?.refreshToken);
passo("login por e-mail + código (código errado → CODIGO_INVALIDO)");

// "Reabrir o app": sessão nova, mesmo armazenamento, sem access token em memória.
const s2 = criarSessao({ baseUrl, armazenamento: disco });
const refreshAntes = disco.valor!.refreshToken;
await Promise.all([s2.iniciar(), s2.iniciar()]); // StrictMode monta duas vezes
assert.equal(s2.obterEstado().fase, "logado");
assert.notEqual(disco.valor!.refreshToken, refreshAntes, "o boot deveria ter rodado o refresh");
await s2.garantirAcesso();
const eu = await s2.api.eu();
assert.equal(eu.email, email);
passo("boot com refresh guardado (dois iniciar() → uma renovação)");

// Várias chamadas ao mesmo tempo com o access token recusado (como um JWT vencido): uma renovação só.
let renovacoes = 0;
const s5 = criarSessao({
  baseUrl,
  armazenamento: disco,
  fetch: (u, i) => {
    if (u.endsWith("/auth/renovar")) renovacoes++;
    const h = new Headers(i.headers);
    // Até a 2ª renovação, as rotas autenticadas vão com um token que o backend recusa.
    if (renovacoes === 1 && h.get("authorization")) h.set("authorization", "Bearer eyJhbGciOiJIUzI1NiJ9.e30.invalido");
    return fetch(u, { ...i, headers: h });
  },
});
await s5.iniciar(); // renovacoes = 1
const [a, b, c] = await Promise.all([s5.api.eu(), s5.api.tarefas.listar(), s5.api.configuracoes.obter()]);
assert.ok(a && b && c);
assert.equal(renovacoes, 2, `esperava 1 renovação no boot + 1 para as 3 chamadas, veio ${renovacoes}`);
passo("3 chamadas com 401 TOKEN_INVALIDO ao mesmo tempo → uma renovação só");

const api = s5.api;
const t = await api.tarefas.criar({ texto: "Comprar filamento (teste do app)", prazo: null });
const editada = await api.tarefas.editar(t.id, { texto: "Comprar filamento PETG", feita: false });
assert.equal(editada.texto, "Comprar filamento PETG");
const feita = await api.tarefas.editar(t.id, { feita: true });
assert.equal(feita.feita, true);
await api.tarefas.apagar(t.id);
const depois = await api.tarefas.listar({ incluirFeitas: true });
assert.ok(!depois.some((x) => x.id === t.id));
passo("tarefas: criar, editar, marcar feita, apagar");

const cfg = await api.configuracoes.definirLocal({ nome: "Curitiba, PR", lat: -25.4278, lon: -49.2731, tzNome: "America/Sao_Paulo" });
assert.equal(cfg.local?.nome, "Curitiba, PR");
passo("trocar a cidade");

await api.dispositivos.listar();
passo("listar dispositivos");

const refreshFinal = disco.valor!.refreshToken;
await s5.sair();
assert.equal(s5.obterEstado().fase, "deslogado");
assert.equal(disco.valor, null);
// O refresh revogado não serve mais.
const s6 = criarSessao({ baseUrl, armazenamento: { ...memoria(), valor: null, lerSessao: async () => ({ refreshToken: refreshFinal, usuario: eu }) } });
await s6.iniciar();
assert.equal(s6.obterEstado().fase, "deslogado");
passo("sair revoga no backend; refresh antigo → deslogado");

console.log("\nTudo certo.");
