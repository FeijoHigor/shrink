import { and, eq, gte, inArray, isNull, max, or } from "drizzle-orm";
import { Hono } from "hono";
import { criarTarefa, editarTarefa, ordemTarefas, queryTarefas, type Tarefa } from "@shrink/contracts";
import { tarefas } from "../db/schema.ts";
import type { AppEnv, Deps } from "../deps.ts";
import { ErroApi } from "../util/erros.ts";
import { novoId } from "../util/ids.ts";
import { DIA, iso, somarMs } from "../util/tempo.ts";
import { validar } from "../util/validar.ts";

type Linha = typeof tarefas.$inferSelect;
const paraApi = (t: Linha): Tarefa => ({
  id: t.id,
  texto: t.texto,
  prazo: t.prazo,
  feita: t.feita,
  ordem: t.ordem,
  criadaEm: t.criadaEm,
  atualizadaEm: t.atualizadaEm,
});

const naoEncontrada = () => new ErroApi(404, "TAREFA_NAO_ENCONTRADA", "Tarefa não encontrada");

export function rotasTarefas(deps: Deps) {
  const r = new Hono<AppEnv>();
  const { db } = deps;

  const buscar = (usuarioId: string, id: string) => {
    const t = db
      .select()
      .from(tarefas)
      .where(and(eq(tarefas.id, id), eq(tarefas.usuarioId, usuarioId), isNull(tarefas.apagadaEm)))
      .get();
    if (!t) throw naoEncontrada();
    return t;
  };

  r.get("/", validar("query", queryTarefas), (c) => {
    const usuarioId = c.get("usuarioId");
    const { incluirFeitas } = c.req.valid("query");
    // Concluídas somem do app após 7 dias (04 §1, feita_em).
    const limiteFeitas = iso(somarMs(deps.agora(), -7 * DIA));
    const linhas = db
      .select()
      .from(tarefas)
      .where(
        and(
          eq(tarefas.usuarioId, usuarioId),
          isNull(tarefas.apagadaEm),
          incluirFeitas ? or(eq(tarefas.feita, false), gte(tarefas.feitaEm, limiteFeitas)) : eq(tarefas.feita, false),
        ),
      )
      .orderBy(tarefas.ordem)
      .all();
    return c.json(linhas.map(paraApi));
  });

  r.post("/", validar("json", criarTarefa), (c) => {
    const usuarioId = c.get("usuarioId");
    const corpo = c.req.valid("json");
    const agora = iso(deps.agora());
    const maior = db.select({ m: max(tarefas.ordem) }).from(tarefas).where(eq(tarefas.usuarioId, usuarioId)).get();
    const nova: typeof tarefas.$inferInsert = {
      id: novoId("t"),
      usuarioId,
      texto: corpo.texto,
      prazo: corpo.prazo ?? null,
      feita: false,
      ordem: (maior?.m ?? -1) + 1,
      criadaEm: agora,
      atualizadaEm: agora,
    };
    db.insert(tarefas).values(nova).run();
    return c.json(paraApi(buscar(usuarioId, nova.id!)), 201);
  });

  // Antes de "/:id" por clareza (métodos diferentes, sem conflito).
  r.put("/ordem", validar("json", ordemTarefas), (c) => {
    const usuarioId = c.get("usuarioId");
    const { ids } = c.req.valid("json");
    if (new Set(ids).size !== ids.length) throw new ErroApi(400, "VALIDACAO", "ids repetidos");
    const donos = db
      .select({ id: tarefas.id })
      .from(tarefas)
      .where(and(eq(tarefas.usuarioId, usuarioId), isNull(tarefas.apagadaEm), inArray(tarefas.id, ids)))
      .all();
    if (donos.length !== ids.length) throw naoEncontrada();
    const agora = iso(deps.agora());
    db.transaction((tx) => {
      ids.forEach((id, i) =>
        tx.update(tarefas).set({ ordem: i, atualizadaEm: agora }).where(and(eq(tarefas.id, id), eq(tarefas.usuarioId, usuarioId))).run(),
      );
    });
    return c.body(null, 204);
  });

  r.patch("/:id", validar("json", editarTarefa), (c) => {
    const usuarioId = c.get("usuarioId");
    const atual = buscar(usuarioId, c.req.param("id"));
    const corpo = c.req.valid("json");
    const agora = iso(deps.agora());
    const mudanca: Partial<Linha> = { atualizadaEm: agora };
    if (corpo.texto !== undefined) mudanca.texto = corpo.texto;
    if (corpo.prazo !== undefined) mudanca.prazo = corpo.prazo;
    if (corpo.feita !== undefined && corpo.feita !== atual.feita) {
      mudanca.feita = corpo.feita;
      mudanca.feitaEm = corpo.feita ? agora : null;
    }
    db.update(tarefas).set(mudanca).where(eq(tarefas.id, atual.id)).run();
    return c.json(paraApi(buscar(usuarioId, atual.id)));
  });

  r.delete("/:id", (c) => {
    const usuarioId = c.get("usuarioId");
    const atual = buscar(usuarioId, c.req.param("id"));
    const agora = iso(deps.agora());
    db.update(tarefas).set({ apagadaEm: agora, atualizadaEm: agora }).where(eq(tarefas.id, atual.id)).run();
    return c.body(null, 204);
  });

  return r;
}
