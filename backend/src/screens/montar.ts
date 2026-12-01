// Monta o JSON das telas (03 §1) para um dispositivo.
import { createHash } from "node:crypto";
import { and, eq, isNull, max } from "drizzle-orm";
import { usageSnapshot, type Tela, type TelaClima, type TelaIa, type TelaTarefas, type TelasJson } from "@shrink/contracts";
import { lerConfiguracoes } from "../configuracoes/rotas.ts";
import { dispositivos, tarefas, usoSnapshots } from "../db/schema.ts";
import type { Deps } from "../deps.ts";
import { lerProvedor } from "../usage/rotas.ts";
import { iso } from "../util/tempo.ts";
import { formatarClima } from "../weather/servico.ts";
import { diaLocal, formatarPrazo, truncarBytes } from "./datas.ts";
import { FUSO_PADRAO, posixDe } from "./fuso.ts";

const LIMITE_ITENS = 7;

async function telaClima(deps: Deps, usuarioId: string, agora: Date): Promise<TelaClima> {
  const base = { id: "clima", tipo: "clima" as const, titulo: "Clima" };
  const local = lerConfiguracoes(deps, usuarioId).local;
  if (!local) {
    return { ...base, atualizadoEm: null, erro: { codigo: "SEM_LOCALIZACAO", mensagem: "Defina a localização no app" }, dados: null };
  }
  const prev = await deps.clima.obter(local.lat, local.lon, local.tzNome);
  if (!prev) {
    return { ...base, atualizadoEm: null, erro: { codigo: "CLIMA_INDISPONIVEL", mensagem: "Clima indisponível no momento" }, dados: null };
  }
  // Nome curto: "São Paulo, SP" → "São Paulo" (o app manda cidade, estado).
  const nome = truncarBytes(local.nome.split(",")[0]!.trim() || local.nome);
  return {
    ...base,
    atualizadoEm: iso(prev.buscadoEm),
    erro: null,
    dados: { local: nome, ...formatarClima(prev.bruto, agora, local.tzNome) },
  };
}

function telaIa(deps: Deps, usuarioId: string): TelaIa {
  const base = { id: "ia", tipo: "ia" as const, titulo: "Uso de IA", erro: null };
  const p = lerProvedor(deps, usuarioId, "claude");
  if (!p.habilitado) return { ...base, provedores: [] };
  if (p.ondeRoda === "dispositivo") return { ...base, provedores: [{ id: "claude", nome: "Claude", fonte: "dispositivo" }] };
  const s = deps.db
    .select()
    .from(usoSnapshots)
    .where(and(eq(usoSnapshots.usuarioId, usuarioId), eq(usoSnapshots.provedor, "claude")))
    .get();
  const snap = s ? usageSnapshot.safeParse(JSON.parse(s.json)) : null;
  return { ...base, provedores: [{ id: "claude", nome: "Claude", fonte: "backend", snapshot: snap?.success ? snap.data : null }] };
}

function telaTarefas(deps: Deps, usuarioId: string, agora: Date, tz: string): TelaTarefas {
  const pendentes = deps.db
    .select()
    .from(tarefas)
    .where(and(eq(tarefas.usuarioId, usuarioId), eq(tarefas.feita, false), isNull(tarefas.apagadaEm)))
    .all();
  const ultima = deps.db.select({ m: max(tarefas.atualizadaEm) }).from(tarefas).where(eq(tarefas.usuarioId, usuarioId)).get();
  const hoje = diaLocal(agora, tz);
  const atrasada = (p: string | null) => p !== null && p < hoje;
  // Atrasadas primeiro, depois por prazo (sem prazo no fim), depois pela ordem manual.
  pendentes.sort((a, b) => {
    const aa = atrasada(a.prazo) ? 0 : 1;
    const ab = atrasada(b.prazo) ? 0 : 1;
    if (aa !== ab) return aa - ab;
    const pa = a.prazo ?? "9999-12-31";
    const pb = b.prazo ?? "9999-12-31";
    if (pa !== pb) return pa < pb ? -1 : 1;
    return a.ordem - b.ordem;
  });
  return {
    id: "tarefas",
    tipo: "tarefas",
    titulo: "Tarefas",
    atualizadoEm: ultima?.m ?? null,
    erro: null,
    dados: {
      total: pendentes.length,
      itens: pendentes.slice(0, LIMITE_ITENS).map((t) => ({
        id: t.id,
        texto: truncarBytes(t.texto),
        prazo: t.prazo ? formatarPrazo(t.prazo, hoje) : null,
        atrasada: atrasada(t.prazo),
      })),
    },
  };
}

export async function montarTelas(deps: Deps, dispositivoId: string): Promise<TelasJson> {
  const agora = deps.agora();
  const d = deps.db.select().from(dispositivos).where(eq(dispositivos.id, dispositivoId)).get();
  if (!d) throw new Error("dispositivo sumiu");
  const tz = lerConfiguracoes(deps, d.usuarioId).local?.tzNome ?? FUSO_PADRAO;
  const ordem = JSON.parse(d.ordemTelas) as string[];

  const telas: Tela[] = [];
  for (const id of ordem) {
    if (id === "clima") telas.push(await telaClima(deps, d.usuarioId, agora));
    else if (id === "ia") telas.push(telaIa(deps, d.usuarioId));
    else if (id === "tarefas") telas.push(telaTarefas(deps, d.usuarioId, agora, tz));
  }
  return {
    v: 1,
    geradoEm: iso(agora),
    config: {
      tz: posixDe(tz, agora),
      tzNome: tz,
      intervaloSyncS: d.intervaloSyncS,
      intervaloClaudeS: d.intervaloClaudeS,
      ordem,
      telaInicial: ordem[0] ?? "clima",
    },
    telas,
  };
}

/** ETag = sha256(JSON sem geradoEm)[:16], entre aspas (03 §1). */
export function calcularEtag(t: TelasJson): string {
  const { geradoEm: _, ...resto } = t;
  return `"${createHash("sha256").update(JSON.stringify(resto)).digest("hex").slice(0, 16)}"`;
}

/** Aceita lista, `W/` e com ou sem aspas. */
export function etagConfere(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false;
  const limpo = (s: string) => s.trim().replace(/^W\//, "").replace(/^"|"$/g, "");
  const alvo = limpo(etag);
  return ifNoneMatch.split(",").some((v) => v.trim() === "*" || limpo(v) === alvo);
}
