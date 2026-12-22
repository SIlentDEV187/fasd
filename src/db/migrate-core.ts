import { readFileSync } from "node:fs";
import { is } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import pg from "pg";
import * as schema from "./schema";

const quote = (s: string) => `'${s.replaceAll("'", "''")}'`;

/** Rollen anlegen, Migrationen ausführen, Härtung anwenden. Mehrfach ausführbar. */
export async function runMigrations(ownerUrl: string, passwords: { app: string; worker: string; auth: string }) {
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await client.query("select pg_advisory_lock(727274)");
    for (const [role, pw] of [["crm_app", passwords.app], ["crm_worker", passwords.worker], ["crm_auth", passwords.auth]] as const) {
      const { rowCount } = await client.query("select 1 from pg_roles where rolname = $1", [role]);
      // Rollen gelten clusterweit; parallele Läufe (Tests) können sich kurz überschneiden
      for (let n = 0; ; n++) try { await client.query(`${rowCount ? "alter" : "create"} role ${role} login password ${quote(pw)}`); break; } catch (e) { if (n > 4) throw e; await new Promise((r) => setTimeout(r, 150)); }
    }
    await client.query("create extension if not exists btree_gist; create extension if not exists pg_trgm;");
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    await client.query("begin");
    await client.query(readFileSync("./sql/harden.sql", "utf8"));
    // CHECK-Constraints aus den Enum-Definitionen des Schemas ableiten
    for (const t of Object.values(schema)) {
      if (!is(t, PgTable)) continue;
      const cfg = getTableConfig(t);
      const want = cfg.columns.filter((c) => c.enumValues?.length && c.columnType === "PgText");
      for (const c of want) {
        const name = `${cfg.name}_${c.name}_enum`;
        await client.query(`alter table "${cfg.name}" drop constraint if exists "${name}"`);
        await client.query(`alter table "${cfg.name}" add constraint "${name}" check ("${c.name}" in (${c.enumValues!.map(quote).join(",")}))`);
      }
    }
    await client.query("commit");
  } finally {
    await client.end();
  }
}
