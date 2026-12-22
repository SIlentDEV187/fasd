import "server-only";
import { and, eq, or, sql, type SQL } from "drizzle-orm";
import { documents } from "@/db/schema";
import type { Ctx } from "@/lib/server/context";
import { can, scopeOf } from "@/lib/server/context";
import type { Tx } from "@/lib/server/db";
import { appointmentsInScope, branchVia } from "@/lib/server/scopes";
/** Sichtbarkeit von Dokumenten – gilt für Listen, Download, Suche und Portal gleichermaßen. */
export async function documentAccess(_tx: Tx, ctx: Ctx): Promise<SQL | undefined> { return documentFilter(ctx); }
export function documentFilter(ctx: Ctx): SQL | undefined {
  if (ctx.customerId) return and(eq(documents.portalVisible, true), eq(documents.confidential, false), eq(documents.customerId, ctx.customerId));
  const own = eq(documents.createdBy, ctx.userId); const conf = can(ctx, "employees_confidential:view") ? undefined : or(eq(documents.confidential, false), own); const s = scopeOf(ctx, "documents:view");
  if (s === "all") return conf; if (s === "branch") return and(conf, branchVia(documents.customerId, "customers", ctx));
  // Ohne allgemeines Dokumentenrecht: eigene Uploads und Unterlagen zugewiesener Einsätze
  const es = scopeOf(ctx, "planning:view"); if (!es) return own; return and(conf, or(own, and(eq(documents.entityType, "appointments"), sql`${documents.entityId} in ${appointmentsInScope(ctx, es)}`), and(eq(documents.entityType, "properties"), sql`${documents.entityId} in (select ap.property_id from appointments ap where ap.id in ${appointmentsInScope(ctx, es)})`)));
}
