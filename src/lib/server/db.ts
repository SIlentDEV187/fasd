import "server-only";
import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "@/db/schema";
import { env } from "./env";
import type { Ctx } from "./context";

const g = globalThis as unknown as { __pools?: Map<string, pg.Pool> };
export function pool(urlVar: "DATABASE_URL" | "WORKER_DATABASE_URL" | "AUTH_DATABASE_URL"): pg.Pool {
  g.__pools ??= new Map();
  let p = g.__pools.get(urlVar);
  if (!p) { p = new pg.Pool({ connectionString: env(urlVar), max: 15, idleTimeoutMillis: 30_000 }); p.on("error", (e) => console.error("DB-Verbindungsfehler", e.message)); g.__pools.set(urlVar, p); }
  return p;
}
/** Nur für kontextfreie Funktionen (app.memberships_of …). Ohne Mandantenkontext liefert RLS keine Zeilen. */
export const rawDb = () => drizzle(pool("DATABASE_URL"), { schema });
export type Tx = Parameters<Parameters<NodePgDatabase<typeof schema>["transaction"]>[0]>[0];

/** Einziger Weg zu Mandantendaten: Transaktion mit lokalem Kontext aus verifizierter Identität. */
export async function withTenant<T>(ctx: Pick<Ctx, "userId" | "tenantId"> & { context?: string }, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return rawDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.tenant_id', ${ctx.tenantId}, true), set_config('app.user_id', ${ctx.userId}, true), set_config('app.context', ${ctx.context ?? ""}, true)`);
    return fn(tx);
  });
}
export const setReason = (tx: Tx, reason: string) => tx.execute(sql`select set_config('app.reason', ${reason}, true)`);
export type Row = Record<string, unknown>;
export async function rows<T = Row>(tx: Tx, q: ReturnType<typeof sql>): Promise<T[]> { return (await tx.execute(q)).rows as T[]; }
