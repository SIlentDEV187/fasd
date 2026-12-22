import { env } from "./_env";
import { runMigrations } from "../src/db/migrate-core";
const pw = (u: string) => decodeURIComponent(new URL(u).password);
await runMigrations(env("OWNER_DATABASE_URL"), { app: pw(env("DATABASE_URL")), worker: pw(env("WORKER_DATABASE_URL")), auth: pw(env("AUTH_DATABASE_URL")) });
console.log("Migrationen und Härtung angewendet.");
