import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
const exe = process.env.PLAYWRIGHT_CHROMIUM ?? (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
export default defineConfig({ testDir: "tests/e2e", timeout: 60_000, fullyParallel: true, workers: 3, retries: 0, reporter: [["list"]], use: { actionTimeout: 8_000, navigationTimeout: 15_000, baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000", locale: "de-DE", timezoneId: "Europe/Berlin", launchOptions: exe ? { executablePath: exe } : {} }, webServer: process.env.E2E_EXTERNAL ? undefined : { command: "npm run start", url: "http://localhost:3000/api/health", reuseExistingServer: true, env: { E2E: "1" } } });
