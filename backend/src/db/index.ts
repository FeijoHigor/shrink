import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema.ts";

export type Banco = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

const PASTA_MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "drizzle");

/** Abre o SQLite (":memory:" nos testes), liga WAL/FK e aplica as migrations. */
export function abrirBanco(caminho: string): Banco {
  if (caminho !== ":memory:") mkdirSync(dirname(caminho), { recursive: true });
  const sqlite = new Database(caminho);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: PASTA_MIGRATIONS });
  return db as Banco;
}

export { schema };
