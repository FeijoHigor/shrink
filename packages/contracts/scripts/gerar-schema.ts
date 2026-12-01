// Gera packages/contracts/schema/*.schema.json a partir do Zod.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { statusDispositivo, telasJson, usageSnapshot } from "../src/index.ts";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "schema");
mkdirSync(dir, { recursive: true });

const alvos = { telas: telasJson, "status-dispositivo": statusDispositivo, "usage-snapshot": usageSnapshot };
for (const [nome, schema] of Object.entries(alvos)) {
  const js = z.toJSONSchema(schema, { target: "draft-2020-12" });
  writeFileSync(join(dir, `${nome}.schema.json`), JSON.stringify(js, null, 2) + "\n");
  console.log(`schema/${nome}.schema.json`);
}
