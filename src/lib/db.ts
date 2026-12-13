import { drizzle } from "drizzle-orm/bun-sqlite";
import { Database } from "bun:sqlite";
import * as schema from "./schema";
import { join } from "path";
import { mkdirSync } from "fs";

const dataDir = join(process.cwd(), "data");
mkdirSync(dataDir, { recursive: true });

const sqlite = new Database(join(dataDir, "prepped.db"));
sqlite.run("PRAGMA journal_mode = WAL");
sqlite.run("PRAGMA foreign_keys = ON");

export const db = drizzle(sqlite, { schema });

// Seed default tags on first run (collections are seeded per-user on signup)
const shouldSeed = import.meta.env.SEED_DEFAULTS || process.env.SEED_DEFAULTS;
if (shouldSeed === "true" || shouldSeed === "1") {
  import("./seed").then(({ seedDefaults }) => seedDefaults());
}
