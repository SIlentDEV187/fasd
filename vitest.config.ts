import path from "node:path";
import { defineConfig } from "vitest/config";
export default defineConfig({ resolve: { alias: { "@": path.resolve(import.meta.dirname, "src"), "server-only": path.resolve(import.meta.dirname, "tests/stubs/empty.ts") } }, test: { include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"], globalSetup: ["tests/global-setup.ts"], setupFiles: ["tests/env.ts"], testTimeout: 20_000, hookTimeout: 30_000, maxWorkers: 4 } });
