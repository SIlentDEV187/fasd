import pg from "pg";
import { env } from "./_env";
/** Nur Entwicklung: leert die lokale Datenbank vollständig. */
const url = new URL(env("OWNER_DATABASE_URL")); if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1", "db"].includes(url.hostname)) throw new Error("reset ist nur für lokale Entwicklungsdatenbanken erlaubt");
const c = new pg.Client({ connectionString: url.toString() }); await c.connect(); await c.query("drop schema if exists public cascade; drop schema if exists auth cascade; drop schema if exists app cascade; drop schema if exists drizzle cascade; create schema public;"); await c.end(); console.log("Datenbank geleert.");
