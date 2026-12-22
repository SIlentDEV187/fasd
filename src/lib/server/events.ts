import "server-only";
import { outboxEvents } from "@/db/schema";
import type { Ctx } from "./context";
import type { Tx } from "./db";
/** Schreibt ein Fachereignis in den Outbox. dedupeKey ⇒ höchstens ein Ereignis je Schlüssel. */
export async function emit(tx: Tx, ctx: Pick<Ctx, "depth">, type: string, entityType: string, entityId: string, payload: Record<string, unknown> = {}, dedupeKey?: string) {
  await tx.insert(outboxEvents).values({ type, entityType, entityId, payload, depth: ctx.depth, dedupeKey }).onConflictDoNothing();
}
