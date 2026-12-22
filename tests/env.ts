import { existsSync } from "node:fs";
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
const db = process.env.TEST_DB_NAME ?? "crm_test";
for (const k of ["OWNER_DATABASE_URL", "DATABASE_URL", "WORKER_DATABASE_URL", "AUTH_DATABASE_URL"]) { const u = new URL(process.env[k]!); u.pathname = `/${db}`; process.env[k] = u.toString(); }
process.env.STORAGE_DRIVER = "fs"; process.env.STORAGE_PATH = `./storage/test-${db}`; delete process.env.SMTP_URL; delete process.env.ANTHROPIC_API_KEY;
