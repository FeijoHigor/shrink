import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { and, isNotNull, lt } from "drizzle-orm";
import { tarefas } from "./db/schema.ts";
import type { Deps } from "./deps.ts";
import { DIA, iso, somarMs } from "./util/tempo.ts";

const BACKUPS_GUARDADOS = 7;

/** Apaga de vez as tarefas em soft delete há mais de 30 dias. */
export function limparTarefasApagadas(deps: Deps): number {
  const limite = iso(somarMs(deps.agora(), -30 * DIA));
  return deps.db.delete(tarefas).where(and(isNotNull(tarefas.apagadaEm), lt(tarefas.apagadaEm, limite))).run().changes;
}

/** Backup do SQLite (API online do better-sqlite3, equivalente ao `.backup`), rotacionado em 7 arquivos. */
export async function fazerBackup(deps: Deps, pasta: string): Promise<string> {
  mkdirSync(pasta, { recursive: true });
  const arquivo = join(pasta, `shrink-${iso(deps.agora()).slice(0, 10)}.db`);
  await deps.db.$client.backup(arquivo);
  const antigos = readdirSync(pasta).filter((f) => /^shrink-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
  for (const f of antigos.slice(0, Math.max(0, antigos.length - BACKUPS_GUARDADOS))) rmSync(join(pasta, f));
  return arquivo;
}

export function agendarManutencao(deps: Deps): NodeJS.Timeout {
  const rodar = async () => {
    try {
      const n = limparTarefasApagadas(deps);
      if (n) console.log(`[manutencao] ${n} tarefa(s) apagada(s) de vez`);
      if (deps.env.pastaBackup) console.log(`[manutencao] backup em ${await fazerBackup(deps, deps.env.pastaBackup)}`);
    } catch (e) {
      console.error("[manutencao] falhou:", (e as Error).message);
    }
  };
  void rodar();
  const t = setInterval(rodar, DIA);
  t.unref();
  return t;
}
