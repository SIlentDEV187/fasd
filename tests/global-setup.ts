import pg from "pg";
import "./env";
import { runMigrations } from "../src/db/migrate-core";
/** Leert ausschließlich die Testdatenbank und spielt alle Migrationen neu ein (prüft damit auch die Migrationskette). */
export default async function setup() { const url = new URL(process.env.OWNER_DATABASE_URL!); if (!url.pathname.includes("test")) throw new Error("Tests laufen nur gegen eine Datenbank mit „test“ im Namen"); const c = new pg.Client({ connectionString: url.toString() }); await c.connect(); await c.query("drop schema if exists public cascade; drop schema if exists auth cascade; drop schema if exists app cascade; drop schema if exists drizzle cascade; create schema public;"); await c.end(); const pw = (k: string) => decodeURIComponent(new URL(process.env[k]!).password); await runMigrations(url.toString(), { app: pw("DATABASE_URL"), worker: pw("WORKER_DATABASE_URL"), auth: pw("AUTH_DATABASE_URL") }); }
