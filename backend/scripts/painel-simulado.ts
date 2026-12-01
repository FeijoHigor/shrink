// Faz o que o ESP32 faria: claim → GET /device/screens (If-None-Match) → POST /device/status.
// Guarda token, ETag e o último JSON em backend/out/ (fora do git).
//
//   npm run painel-simulado -- --codigo K7Q2-9XMD     primeiro uso (claim)
//   npm run painel-simulado                           próximos (usa o token salvo)
//   opções: --url http://localhost:3000  --hwid a4cf12000001  --out ./out
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { bytesUtf8, LIMITE_TELAS_BYTES, telasJson, type StatusDispositivo } from "@shrink/contracts";

const { values: a } = parseArgs({
  options: {
    url: { type: "string", default: process.env.SHRINK_URL ?? "http://localhost:3000" },
    codigo: { type: "string" },
    hwid: { type: "string", default: "a4cf12000001" },
    out: { type: "string", default: "out" },
    fw: { type: "string", default: "0.0.0-simulado" },
  },
});

const base = a.url!.replace(/\/$/, "") + "/v1";
const pasta = resolve(a.out!);
mkdirSync(pasta, { recursive: true });
const arqToken = join(pasta, "painel-token.json");
const arqEtag = join(pasta, "etag.txt");
const arqTelas = join(pasta, "telas.json");

function falhar(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

async function erroDe(r: Response) {
  try {
    return ((await r.json()) as { erro?: { codigo?: string } }).erro?.codigo ?? `HTTP ${r.status}`;
  } catch {
    return `HTTP ${r.status}`;
  }
}

// 1. Claim (só sem token salvo, ou com --codigo explícito)
let token: string | undefined = existsSync(arqToken) ? JSON.parse(readFileSync(arqToken, "utf8")).deviceToken : undefined;
if (a.codigo) {
  const r = await fetch(`${base}/device/claim`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ codigo: a.codigo, hwId: a.hwid, fw: a.fw }),
  });
  if (!r.ok) falhar(`claim: ${r.status} ${await erroDe(r)}`);
  const corpo = (await r.json()) as { deviceId: string; deviceToken: string };
  writeFileSync(arqToken, JSON.stringify(corpo, null, 2));
  rmSync(arqEtag, { force: true });
  token = corpo.deviceToken;
  console.log(`✓ claim: ${corpo.deviceId}`);
}
if (!token) falhar("sem token salvo: rode com --codigo <código> (npm run cli -- codigo-pareamento <email>)");

const auth = { Authorization: `Bearer ${token}` };

async function buscarTelas(rotulo: string) {
  const etag = existsSync(arqEtag) ? readFileSync(arqEtag, "utf8").trim() : undefined;
  const r = await fetch(`${base}/device/screens`, { headers: { ...auth, ...(etag ? { "If-None-Match": etag } : {}) } });
  if (r.status === 304) {
    console.log(`✓ ${rotulo}: 304 Not Modified (ETag ${etag}) — nada a redesenhar`);
    return 304;
  }
  if (r.status === 401) {
    const codigo = await erroDe(r);
    if (codigo === "DISPOSITIVO_REVOGADO") {
      rmSync(arqToken, { force: true }); // como o firmware: apaga só o token
      falhar("DISPOSITIVO_REVOGADO: token apagado, volte ao provisionamento");
    }
    falhar(`${codigo}: erro transitório (o firmware faria backoff)`);
  }
  if (!r.ok) falhar(`screens: ${r.status} ${await erroDe(r)}`);
  const texto = await r.text();
  const bytes = bytesUtf8(texto);
  const p = telasJson.safeParse(JSON.parse(texto));
  if (!p.success) falhar(`JSON das telas fora do contrato: ${p.error.message}`);
  if (bytes > LIMITE_TELAS_BYTES) falhar(`JSON das telas tem ${bytes} B (> 6 KB)`);
  writeFileSync(arqTelas, JSON.stringify(p.data, null, 2) + "\n");
  writeFileSync(arqEtag, r.headers.get("etag") ?? "");
  const tarefas = p.data.telas.find((t) => t.tipo === "tarefas");
  console.log(`✓ ${rotulo}: 200, ${bytes} B, ETag ${r.headers.get("etag")}, salvo em ${arqTelas}`);
  for (const t of p.data.telas) console.log(`   · ${t.id}${t.erro ? ` (erro: ${t.erro.codigo})` : ""}`);
  if (tarefas?.tipo === "tarefas") for (const i of tarefas.dados.itens) console.log(`     - ${i.texto}${i.prazo ? ` [${i.prazo}]` : ""}${i.atrasada ? " (atrasada)" : ""}`);
  return 200;
}

await buscarTelas("telas");
const segunda = await buscarTelas("telas de novo");
if (segunda !== 304) console.warn("! a segunda chamada não deu 304 (algo mudou entre as duas?)");

// 3. Status
const status: StatusDispositivo = {
  fw: a.fw!,
  uptimeS: Math.round(process.uptime()),
  heapLivre: 112000,
  heapMinimo: 61000,
  wifi: { ssid: "Simulado", rssi: -60 },
  telaAtual: "tarefas",
  claude: { status: "nao_configurado", ultimoOkEm: null, ultimoHttp: null },
  ultimoErro: null,
};
const rs = await fetch(`${base}/device/status`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(status) });
if (rs.status !== 204) falhar(`status: ${rs.status} ${await erroDe(rs)}`);
console.log("✓ status: 204");
