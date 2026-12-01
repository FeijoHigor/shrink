import { and, desc, eq, isNull } from "drizzle-orm";
import { statusDispositivo, type Dispositivo } from "@shrink/contracts";
import { codigosPareamento, dispositivos, dispositivoStatus } from "../db/schema.ts";
import type { Deps } from "../deps.ts";
import { codigoPareamento, normalizarCodigoPareamento, sha256, tokenDispositivo } from "../util/cripto.ts";
import { ErroApi } from "../util/erros.ts";
import { novoId } from "../util/ids.ts";
import { iso, MIN, somarMs } from "../util/tempo.ts";

export const VALIDADE_PAREAMENTO_MS = 10 * MIN;
export const MAX_STATUS_GUARDADOS = 100;

type Linha = typeof dispositivos.$inferSelect;

export function ultimoStatus(deps: Deps, dispositivoId: string) {
  const s = deps.db
    .select({ json: dispositivoStatus.json })
    .from(dispositivoStatus)
    .where(eq(dispositivoStatus.dispositivoId, dispositivoId))
    .orderBy(desc(dispositivoStatus.id))
    .get();
  if (!s) return null;
  const p = statusDispositivo.safeParse(JSON.parse(s.json));
  return p.success ? p.data : null;
}

export function paraApi(deps: Deps, d: Linha): Dispositivo {
  return {
    id: d.id,
    nome: d.nome,
    hwId: d.hwId,
    fw: d.fw,
    pareadoEm: d.pareadoEm,
    vistoEm: d.vistoEm,
    ordemTelas: JSON.parse(d.ordemTelas) as string[],
    intervaloSyncS: d.intervaloSyncS,
    intervaloClaudeS: d.intervaloClaudeS,
    status: ultimoStatus(deps, d.id),
  };
}

/** Código de pareamento: 8 caracteres base32 sem ambiguidade, 10 min, uso único. Só o hash fica no banco. */
export function criarCodigoPareamento(deps: Deps, usuarioId: string) {
  const codigo = codigoPareamento();
  const expiraEm = iso(somarMs(deps.agora(), VALIDADE_PAREAMENTO_MS));
  deps.db
    .insert(codigosPareamento)
    .values({ id: novoId("cp"), usuarioId, codigoHash: sha256(normalizarCodigoPareamento(codigo)), expiraEm })
    .run();
  return { codigo, expiraEm };
}

/**
 * Claim: troca o código por um token. Re-claim do mesmo hwId para o mesmo usuário
 * reaproveita a linha (token novo, o antigo deixa de valer). 409 se inválido/expirado/usado.
 */
export function claim(deps: Deps, corpo: { codigo: string; hwId: string; fw: string }) {
  const agora = iso(deps.agora());
  const hash = sha256(normalizarCodigoPareamento(corpo.codigo));
  const hwId = corpo.hwId.toLowerCase();
  return deps.db.transaction((tx) => {
    const cod = tx.select().from(codigosPareamento).where(eq(codigosPareamento.codigoHash, hash)).get();
    if (!cod || cod.usadoEm || cod.expiraEm <= agora) {
      throw new ErroApi(409, "CODIGO_PAREAMENTO_INVALIDO", "Código de pareamento inválido, expirado ou já usado");
    }
    const token = tokenDispositivo();
    const tokenHash = sha256(token);
    const existente = tx
      .select()
      .from(dispositivos)
      .where(and(eq(dispositivos.usuarioId, cod.usuarioId), eq(dispositivos.hwId, hwId)))
      .get();
    let id: string;
    if (existente) {
      id = existente.id;
      tx.update(dispositivos).set({ tokenHash, fw: corpo.fw, pareadoEm: agora, revogadoEm: null }).where(eq(dispositivos.id, id)).run();
    } else {
      id = novoId("dev");
      tx.insert(dispositivos).values({ id, usuarioId: cod.usuarioId, hwId, tokenHash, fw: corpo.fw, pareadoEm: agora }).run();
    }
    tx.update(codigosPareamento).set({ usadoEm: agora, dispositivoId: id }).where(eq(codigosPareamento.id, cod.id)).run();
    return { deviceId: id, deviceToken: token };
  });
}

export function listarAtivos(deps: Deps, usuarioId: string) {
  return deps.db
    .select()
    .from(dispositivos)
    .where(and(eq(dispositivos.usuarioId, usuarioId), isNull(dispositivos.revogadoEm)))
    .orderBy(dispositivos.pareadoEm)
    .all();
}

export function buscarAtivo(deps: Deps, usuarioId: string, id: string) {
  const d = deps.db
    .select()
    .from(dispositivos)
    .where(and(eq(dispositivos.id, id), eq(dispositivos.usuarioId, usuarioId), isNull(dispositivos.revogadoEm)))
    .get();
  if (!d) throw new ErroApi(404, "DISPOSITIVO_NAO_ENCONTRADO", "Dispositivo não encontrado");
  return d;
}

/** Guarda o status e mantém só as últimas 100 linhas do dispositivo. */
export function registrarStatus(deps: Deps, dispositivoId: string, corpo: unknown, fw: string) {
  const agora = iso(deps.agora());
  deps.db.transaction((tx) => {
    tx.insert(dispositivoStatus).values({ dispositivoId, recebidoEm: agora, json: JSON.stringify(corpo) }).run();
    deps.db.$client
      .prepare(
        `DELETE FROM dispositivo_status WHERE dispositivo_id = ? AND id NOT IN (
           SELECT id FROM dispositivo_status WHERE dispositivo_id = ? ORDER BY id DESC LIMIT ?)`,
      )
      .run(dispositivoId, dispositivoId, MAX_STATUS_GUARDADOS);
    tx.update(dispositivos).set({ vistoEm: agora, fw }).where(eq(dispositivos.id, dispositivoId)).run();
  });
}
