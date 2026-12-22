import "server-only";
import { and, asc, count, eq, inArray, notInArray, sql } from "drizzle-orm";
import { appointments, billableItems, changeOrders, checklistItems, checklists, contracts, expenses, orderItems, orders, timeEntries } from "@/db/schema";
import { AppError, conflict, notFound } from "@/lib/errors";
import { todayISO } from "@/lib/format";
import type { Ctx } from "@/lib/server/context";
import { setReason, type Tx } from "@/lib/server/db";
import { emit } from "@/lib/server/events";
import { orderGuards } from "../registry";
import type { OrderRow } from "../types";

type S = OrderRow["status"];
export const ORDER_TRANSITIONS: Record<S, S[]> = {
  entwurf: ["freigegeben", "storniert"], freigegeben: ["ungeplant", "storniert"], ungeplant: ["geplant", "blockiert", "storniert"], geplant: ["bestaetigt", "ungeplant", "unterwegs", "in_bearbeitung", "blockiert", "storniert"], bestaetigt: ["geplant", "unterwegs", "in_bearbeitung", "blockiert", "storniert"], unterwegs: ["in_bearbeitung", "geplant", "blockiert"], in_bearbeitung: ["pausiert", "blockiert", "qualitaetspruefung"], pausiert: ["in_bearbeitung", "blockiert", "storniert"], blockiert: ["ungeplant", "geplant", "in_bearbeitung", "storniert"], qualitaetspruefung: ["in_bearbeitung", "abgenommen", "blockiert"], abgenommen: ["abgeschlossen", "qualitaetspruefung"], abgeschlossen: [], storniert: [],
};
export async function lockOrder(tx: Tx, id: string): Promise<OrderRow> { const [o] = await tx.select().from(orders).where(eq(orders.id, id)).for("update"); if (!o) throw notFound("Auftrag"); return o; }

/** Hinderungsgründe für Abnahme/Abschluss aus Kern und Branchenmodulen. */
export async function completionBlockers(tx: Tx, ctx: Ctx, order: OrderRow, target: "abgenommen" | "abgeschlossen"): Promise<string[]> {
  const out: string[] = [];
  const [co] = await tx.select({ n: count() }).from(changeOrders).where(and(eq(changeOrders.orderId, order.id), inArray(changeOrders.status, ["entwurf", "eingereicht"]))); if (co!.n) out.push(`${co!.n} Nachtrag/Nachträge ohne Entscheidung`);
  const [cl] = await tx.select({ n: count() }).from(checklistItems).innerJoin(checklists, eq(checklists.id, checklistItems.checklistId)).leftJoin(appointments, eq(appointments.id, checklists.appointmentId)).where(and(sql`(${checklists.orderId} = ${order.id} or ${appointments.orderId} = ${order.id})`, eq(checklistItems.required, true), eq(checklistItems.done, false), sql`(${appointments.status} is null or ${appointments.status} not in ('storniert','ausgefallen'))`)); if (cl!.n) out.push(`${cl!.n} offene Pflichtpunkte in Checklisten`);
  if (target === "abgeschlossen") { const [ap] = await tx.select({ n: count() }).from(appointments).where(and(eq(appointments.orderId, order.id), notInArray(appointments.status, ["erledigt", "abgenommen", "storniert", "ausgefallen"]))); if (ap!.n) out.push(`${ap!.n} noch nicht erledigte Einsätze`); }
  for (const g of orderGuards()) out.push(...(await g({ tx, ctx, order, target }))); return out;
}

export async function transitionOrder(tx: Tx, ctx: Ctx, id: string, to: S, reason?: string | null): Promise<OrderRow> {
  const o = await lockOrder(tx, id); if (o.status === to) return o; if (!ORDER_TRANSITIONS[o.status].includes(to)) throw conflict(`Der Statuswechsel ist nicht zulässig.`);
  if (["blockiert", "storniert", "pausiert"].includes(to) && !reason) throw new AppError("Bitte prüfen Sie die Eingaben.", 422, { reason: "Bitte einen Grund angeben" });
  if (to === "abgenommen" || to === "abgeschlossen") { const b = await completionBlockers(tx, ctx, o, to); if (b.length) throw new AppError(`Noch nicht möglich: ${b.join("; ")}.`, 409, undefined, "abschluss_blockiert"); }
  if (to === "storniert") { const [b] = await tx.select({ n: count() }).from(billableItems).where(and(eq(billableItems.orderId, id), eq(billableItems.status, "abgerechnet"))); if (b!.n) throw conflict("Der Auftrag wurde bereits abgerechnet. Bitte zuerst die Rechnung stornieren."); await tx.update(appointments).set({ status: "storniert" }).where(and(eq(appointments.orderId, id), notInArray(appointments.status, ["erledigt", "abgenommen"]))); await tx.update(billableItems).set({ status: "nicht_berechnen" }).where(and(eq(billableItems.orderId, id), eq(billableItems.status, "offen"))); }
  await setReason(tx, reason ?? ""); const now = new Date();
  const [r] = await tx.update(orders).set({ status: to, blockedReason: to === "blockiert" ? reason : null, ...(to === "in_bearbeitung" && !o.actualStart ? { actualStart: now } : {}), ...(["abgenommen", "abgeschlossen"].includes(to) && !o.actualEnd ? { actualEnd: now } : {}) }).where(eq(orders.id, id)).returning();
  if (to === "abgenommen") await createBillables(tx, ctx, r!); await emit(tx, ctx, `order.status.${to}`, "orders", id, { from: o.status, title: o.title, division: o.division, customerId: o.customerId }); return r!;
}
/** Bringt den Auftrag entlang zulässiger Zwischenschritte voran (z. B. aus der Mitarbeiter-App). Rückwärts nie. */
export async function advanceOrder(tx: Tx, ctx: Ctx, id: string, target: "geplant" | "in_bearbeitung" | "qualitaetspruefung" | "abgenommen") {
  const path: S[] = ["entwurf", "freigegeben", "ungeplant", "geplant", "in_bearbeitung", "qualitaetspruefung", "abgenommen"]; let o = await lockOrder(tx, id); const eff = (s: S): S => (["bestaetigt", "unterwegs"].includes(s) ? "geplant" : s === "pausiert" ? "in_bearbeitung" : s); if (["blockiert", "storniert", "abgeschlossen"].includes(o.status)) return o;
  if (o.status === "pausiert" && target !== "geplant") o = await transitionOrder(tx, ctx, id, "in_bearbeitung"); let i = path.indexOf(eff(o.status)); const t = path.indexOf(target); while (i < t) o = await transitionOrder(tx, ctx, id, path[++i]!); return o;
}

/** Abrechenbare Leistungen aus Auftragspositionen und genehmigten Nachträgen. Eindeutige Herkunft ⇒ mehrfach aufrufbar. */
export async function createBillables(tx: Tx, ctx: Ctx, o: OrderRow) {
  if (o.contractId) { const [c] = await tx.select().from(contracts).where(eq(contracts.id, o.contractId)); if (c?.billingMode === "pauschal") { await tx.update(orders).set({ billingStatus: "nicht_abrechenbar" }).where(eq(orders.id, o.id)); return 0; } }
  const from = todayISO(o.actualStart ?? o.plannedStart ?? new Date()), to = todayISO(o.actualEnd ?? new Date()); const base = { customerId: o.customerId, propertyId: o.propertyId, orderId: o.id, contractId: o.contractId, division: o.division, serviceFrom: from < to ? from : to, serviceTo: to };
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, o.id)).orderBy(asc(orderItems.position)); const rows = items.map((i) => ({ ...base, sourceType: "order_item" as const, sourceId: i.id, description: i.description, quantity: i.quantity, unit: i.unit, unitPrice: i.unitPrice, discountPercent: i.discountPercent, taxRate: i.taxRate, net: i.net }));
  if (!rows.length) return 0; const ins = await tx.insert(billableItems).values(rows).onConflictDoNothing().returning({ id: billableItems.id }); await syncBillingStatus(tx, o.id); if (ins.length) await emit(tx, ctx, "order.billable", "orders", o.id, { count: ins.length }, `order.billable:${o.id}`); return ins.length;
}
export async function syncBillingStatus(tx: Tx, orderId: string) { await tx.execute(sql`update orders o set billing_status = x.s from (select case when count(*) filter (where status <> 'nicht_berechnen') = 0 then 'nicht_abrechenbar' when count(*) filter (where status in ('offen','reserviert')) = 0 then 'abgerechnet' when count(*) filter (where status = 'abgerechnet') > 0 then 'teilweise' else 'offen' end s from billable_items where order_id = ${orderId}) x where o.id = ${orderId} and o.billing_status <> x.s`); }

/** Istkosten eines Auftrags: genehmigte/erfasste Zeiten × Kostensatz + direkt zugeordnete Kosten + Materialverbrauch. */
export async function orderCosts(tx: Tx, orderId: string) {
  const [t] = await tx.select({ hours: sql<string>`coalesce(sum(extract(epoch from (coalesce(${timeEntries.endedAt}, now()) - ${timeEntries.startedAt})) / 3600 - coalesce((select sum(extract(epoch from (coalesce(b.ended_at, now()) - b.started_at)) / 3600) from breaks b where b.time_entry_id = ${timeEntries.id}), 0)), 0)::numeric(14,3)::text`, cost: sql<string>`coalesce(sum((extract(epoch from (coalesce(${timeEntries.endedAt}, now()) - ${timeEntries.startedAt})) / 3600 - coalesce((select sum(extract(epoch from (coalesce(b.ended_at, now()) - b.started_at)) / 3600) from breaks b where b.time_entry_id = ${timeEntries.id}), 0)) * coalesce(${timeEntries.costRate}, 0)), 0)::numeric(14,2)::text` }).from(timeEntries).where(and(eq(timeEntries.orderId, orderId), sql`${timeEntries.status} <> 'abgelehnt'`));
  const [e] = await tx.select({ s: sql<string>`coalesce(sum(${expenses.net}), 0)::text` }).from(expenses).where(eq(expenses.orderId, orderId)); const [m] = (await tx.execute(sql`select coalesce(sum(-quantity * coalesce(unit_cost, 0)), 0)::numeric(14,2)::text s from stock_movements where order_id = ${orderId} and kind in ('verbrauch','ausgang')`)).rows as Array<{ s: string }>;
  const total = (Number(t!.cost) + Number(e!.s) + Number(m!.s)).toFixed(2); return { hours: t!.hours, personnel: t!.cost, direct: e!.s, material: m!.s, total };
}
