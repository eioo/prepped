import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import {
  legacyBaselineCount,
  migrationRecordCount,
  stampLegacyMigrations,
} from "../scripts/migration-support.mjs";

function withTemporaryDatabase(run: (sqlite: Database, directory: string) => void) {
  const directory = mkdtempSync(join(tmpdir(), "prepped-migrations-"));
  const sqlite = new Database(join(directory, "prepped.db"));

  try {
    sqlite.run("PRAGMA foreign_keys = ON");
    run(sqlite, directory);
  } finally {
    sqlite.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

test("reviewed migrations create the complete schema", () => {
  withTemporaryDatabase((sqlite) => {
    migrate(drizzle(sqlite), { migrationsFolder: resolve("drizzle") });

    const tables = new Set(
      (
        sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{
          name: string;
        }>
      ).map((row) => row.name),
    );
    for (const table of [
      "recipes",
      "shopping_lists",
      "recipe_comments",
      "notifications",
      "recipe_flows",
    ]) {
      expect(tables.has(table), `missing table: ${table}`).toBe(true);
    }
  });
});

test("records a complete legacy schema without replaying migrations", () => {
  withTemporaryDatabase((sqlite) => {
    migrate(drizzle(sqlite), { migrationsFolder: resolve("drizzle") });
    sqlite.exec('DROP TABLE "__drizzle_migrations"');

    const count = legacyBaselineCount(sqlite);
    expect(count).toBe(6);
    stampLegacyMigrations(sqlite, resolve("."), count);
    expect(migrationRecordCount(sqlite)).toBe(6);
  });
});

test("leaves an absent idempotent migration for Drizzle to apply", () => {
  withTemporaryDatabase((sqlite) => {
    migrate(drizzle(sqlite), { migrationsFolder: resolve("drizzle") });
    sqlite.exec(
      'DROP TABLE "notifications"; ALTER TABLE "users" DROP COLUMN "locale"; DROP TABLE "__drizzle_migrations"',
    );

    const count = legacyBaselineCount(sqlite);
    expect(count).toBe(4);
    stampLegacyMigrations(sqlite, resolve("."), count);
    migrate(drizzle(sqlite), { migrationsFolder: resolve("drizzle") });

    const notificationTable = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'notifications'")
      .get();
    expect(notificationTable).toBeTruthy();
    expect(migrationRecordCount(sqlite)).toBe(7);
  });
});

test("refuses to baseline an incomplete core schema", () => {
  withTemporaryDatabase((sqlite) => {
    migrate(drizzle(sqlite), { migrationsFolder: resolve("drizzle") });
    sqlite.exec('DROP INDEX "recipes_slug_created_by_unique"; DROP TABLE "__drizzle_migrations"');

    expect(() => legacyBaselineCount(sqlite)).toThrow(/partial core schema/);
  });
});
