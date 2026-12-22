import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { billableItems, customers, invoiceItems, invoices } from "@/db/schema";
import { AppError, conflict, notFound } from "@/lib/errors";
import { todayISO } from "@/lib/format";
import { totals } from "@/lib/money";
import type { Ctx } from "@/lib/server/context";
import type { Tx } from "@/lib/server/db";
import { emit } from "@/lib/server/events";
import { syncBillingStatus } from "../orders/service";
export type InvoiceRow = typeof invoices.$inferSelect;

/** § 13b UStG: nur mit gültigem Nachweis, fachlicher Freigabe und ausschließlich Gebäudereinigungsleistungen. */
export const reverseChargeApplies = (c: typeof customers.$inferSelect, divisions: string[], day = todayISO()) => c.reverseCharge && Boolean(c.reverseChargeApprovedBy) && Boolean(c.reverseChargeProofUntil && c.reverseChargeProofUntil >= day) && divisions.length > 0 && divisions.every((d) => d === "reinigung");

/** Rechnungsentwurf aus abrechenbaren Leistungen. Reserviert die Leistungen (Sperre) – keine Leistung in zwei Rechnungen. */
export async function createInvoiceDraft(tx: Tx, ctx: Ctx, i: { billableIds: string[]; type?: InvoiceRow["type"]; introText?: string | null }) {
  const items = await tx.select().from(billableItems).where(and(inArray(billableItems.id, i.billableIds), eq(billableItems.status, "offen"))).orderBy(asc(billableItems.serviceFrom), asc(billableItems.createdAt), asc(billableItems.id)).for("update"); if (!items.length || items.length !== new Set(i.billableIds).size) throw conflict("Mindestens eine Leistung ist bereits abgerechnet oder einem Entwurf zugeordnet.");
  const cid = items[0]!.customerId; if (items.some((x) => x.customerId !== cid)) throw new AppError("Alle Leistungen müssen zum selben Kunden gehören."); const [c] = await tx.select().from(customers).where(eq(customers.id, cid)); if (!c) throw notFound("Kunde");
  const same = <K extends "orderId" | "contractId" | "propertyId" | "division">(k: K) => (items.every((x) => x[k] === items[0]![k]) ? items[0]![k] : null); const rc = reverseChargeApplies(c, items.map((x) => x.division)); const t = totals(items, { reverseCharge: rc });
  const [inv] = await tx.insert(invoices).values({ type: i.type ?? (new Set(items.map((x) => x.orderId)).size > 1 ? "sammel" : "einzel"), customerId: cid, orderId: same("orderId"), contractId: same("contractId"), propertyId: same("propertyId"), division: same("division"), branchId: c.branchId, periodStart: items.map((x) => x.serviceFrom).sort()[0], periodEnd: items.map((x) => x.serviceTo).sort().at(-1), taxCategory: rc ? "AE" : "S", taxNote: rc ? "Steuerschuldnerschaft des Leistungsempfängers (§ 13b Abs. 2 Nr. 8 UStG)" : null, taxApprovedBy: rc ? c.reverseChargeApprovedBy : null, introText: i.introText, buyerReference: c.leitwegId, net: t.net, tax: t.tax, gross: t.gross }).returning();
  let n = 0; for (const x of items) { const [ii] = await tx.insert(invoiceItems).values({ invoiceId: inv!.id, position: ++n, description: x.description, quantity: x.quantity, unit: x.unit, unitPrice: x.unitPrice, discountPercent: x.discountPercent, taxRate: rc ? "0" : x.taxRate, net: x.net, periodStart: x.serviceFrom, periodEnd: x.serviceTo }).returning(); await tx.update(billableItems).set({ status: "reserviert", invoiceItemId: ii!.id }).where(eq(billableItems.id, x.id)); }
  for (const oid of new Set(items.flatMap((x) => x.orderId ?? []))) await syncBillingStatus(tx, oid); await emit(tx, ctx, "invoice.drafted", "invoices", inv!.id, { customerId: cid, net: t.net }); return inv!;
}
