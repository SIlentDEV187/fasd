import { defineConfig } from "drizzle-kit";
export default defineConfig({ dialect: "postgresql", schema: ["./src/db/schema/index.ts", "./src/db/auth-schema.ts"], out: "./drizzle", schemaFilter: ["public", "auth"] });
