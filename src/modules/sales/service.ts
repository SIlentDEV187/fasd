import "server-only";
import { and, asc, desc, eq, max } from "drizzle-orm";
import { contracts, customers, leads, orderItems, orders, properties, quoteAcceptances, quoteItems, quotes, quoteVersions } from "@/db/schema";
import { AppError, conflict, notFound } from "@/lib/errors";
import { todayISO } from "@/lib/format";
import { D, eur, lineNet, totals } from "@/lib/money";
import type { Ctx } from "@/lib/server/context";
import type { Tx } from "@/lib/server/db";
import { emit } from "@/lib/server/events";
import { nextNumber } from "@/lib/server/numbering";
import { moveLeadTo } from "../crm";

export type QuoteRow = typeof quotes.$inferSelect; export type VersionRow = typeof quoteVersions.$inferSelect;
export interface QuoteItemInput { kind: "position" | "text" | "zwischensumme" | "zuschlag"; serviceId?: string | null; productId?: string | null; description: string; quantity: number; unit: string; unitPrice: number; discountPercent: number; taxRate: number; unitCost?: number | null }

export async function loadQuote(tx: Tx, id: string, lock = false): Promise<{ quote: QuoteRow; version: VersionRow }> {
  const q = tx.select().from(quotes).where(eq(quotes.id, id)); const [quote] = lock ? await q.for("update") : await q; if (!quote) throw notFound("Angebot");
  const [version] = await tx.select().from(quoteVersions).where(and(eq(quoteVersions.quoteId, id), eq(quoteVersions.version, quote.currentVersion))); return { quote, version: version! };
}
export const itemsOf = (tx: Tx, versionId: string) => tx.select().from(quoteItems).where(eq(quoteItems.versionId, versionId)).orderBy(asc(quoteItems.position));

/** Ersetzt die Positionen eines Entwurfs und rechnet alle Summen serverseitig neu. */
export async function writeItems(tx: Tx, quote: QuoteRow, version: VersionRow, items: QuoteItemInput[], discountPercent: number) {
  if (!["entwurf", "pruefung"].includes(version.status)) throw conflict("Nur Entwürfe können bearbeitet werden. Bitte eine neue Version anlegen.");
  await tx.delete(quoteItems).where(eq(quoteItems.versionId, version.id));
  let running = D(0);
  const lines = items.map((i, n) => {
    const priced = i.kind === "position" || i.kind === "zuschlag"; const net = priced ? lineNet(i) : D(0); if (priced) running = running.plus(net);
    const shown = i.kind === "zwischensumme" ? eur(running) : net.toFixed(2);
    return { versionId: version.id, position: n + 1, kind: i.kind, serviceId: i.serviceId || null, productId: i.productId || null, description: i.description, quantity: String(i.quantity), unit: i.unit, unitPrice: eur(i.unitPrice), discountPercent: String(i.discountPercent), taxRate: String(i.taxRate), net: shown, unitCost: i.unitCost == null ? null : eur(i.unitCost) };
  });
  if (lines.length) await tx.insert(quoteItems).values(lines);
  const priced = lines.filter((l) => l.kind === "position" || l.kind === "zuschlag"); const t = totals(priced, { discountPercent });
  const costs = priced.filter((l) => l.unitCost != null); const internalCost = costs.length ? eur(costs.reduce((s, l) => s.plus(D(l.unitCost).mul(l.quantity)), D(0))) : null;
  await tx.update(quoteVersions).set({ net: t.net, tax: t.tax, gross: t.gross, discountPercent: String(discountPercent), internalCost }).where(eq(quoteVersions.id, version.id)); await tx.update(quotes).set({ net: t.net, gross: t.gross }).where(eq(quotes.id, quote.id));
  return t;
}
export async function setQuoteStatus(tx: Tx, quote: QuoteRow, version: VersionRow, status: QuoteRow["status"], extra: Partial<Pick<QuoteRow, "sentAt">> = {}) { await tx.update(quoteVersions).set({ status, ...(extra.sentAt ? { sentAt: extra.sentAt } : {}) }).where(eq(quoteVersions.id, version.id)); await tx.update(quotes).set({ status, ...extra }).where(eq(quotes.id, quote.id)); }

export async function newVersion(tx: Tx, id: string) {
  const { quote, version } = await loadQuote(tx, id, true); if (quote.status === "angenommen") throw conflict("Ein angenommenes Angebot kann nicht mehr geändert werden. Bitte Nachtrag erstellen."); if (["entwurf", "pruefung"].includes(version.status)) return { id, version: version.version };
  await tx.update(quoteVersions).set({ status: "ersetzt" }).where(eq(quoteVersions.id, version.id)); const [m] = await tx.select({ v: max(quoteVersions.version) }).from(quoteVersions).where(eq(quoteVersions.quoteId, id)); const v = (m!.v ?? 0) + 1;
  const [nv] = await tx.insert(quoteVersions).values({ quoteId: id, version: v, status: "entwurf", introText: version.introText, closingText: version.closingText, paymentTerms: version.paymentTerms, validUntil: version.validUntil && version.validUntil > todayISO() ? version.validUntil : null, discountPercent: version.discountPercent, net: version.net, tax: version.tax, gross: version.gross, internalCost: version.internalCost, calculationId: version.calculationId }).returning();
  const items = await itemsOf(tx, version.id); if (items.length) await tx.insert(quoteItems).values(items.map(({ id: _i, createdAt: _c, updatedAt: _u, ...r }) => ({ ...r, versionId: nv!.id })));
  await tx.update(quotes).set({ currentVersion: v, status: "entwurf", validUntil: nv!.validUntil }).where(eq(quotes.id, id)); return { id, version: v };
}

/** Annahme: genau einmal. Wiederholte Aufrufe liefern den bereits erzeugten Auftrag/Vertrag. */
export async function acceptQuote(tx: Tx, ctx: Ctx, a: { id: string; versionId?: string; acceptedByName: string; channel: "intern" | "portal" | "schriftlich" | "telefon"; signatureId?: string | null; contractStart?: string | null }): Promise<{ orderId: string | null; contractId: string | null; repeated: boolean }> {
  const { quote, version } = await loadQuote(tx, a.id, true);
  const [prev] = await tx.select().from(quoteAcceptances).where(eq(quoteAcceptances.quoteId, quote.id));
  if (prev) { if (a.versionId && a.versionId !== prev.versionId) throw conflict("Diese Angebotsversion wurde ersetzt und kann nicht angenommen werden."); return { orderId: prev.orderId, contractId: prev.contractId, repeated: true }; }
  if (a.versionId && a.versionId !== version.id) throw conflict("Diese Angebotsversion wurde ersetzt und kann nicht angenommen werden.");
  if (version.status !== "versendet") throw conflict("Nur ein versendetes Angebot kann angenommen werden."); if (version.validUntil && version.validUntil < todayISO()) throw conflict("Das Angebot ist abgelaufen. Bitte eine neue Version anlegen.");
  let orderId: string | null = null, contractId: string | null = null; const items = await itemsOf(tx, version.id);
  if (quote.target === "vertrag") {
    const [c] = await tx.insert(contracts).values({ number: await nextNumber(tx, "contract", "V"), title: quote.title, customerId: quote.customerId, propertyId: quote.propertyId, branchId: quote.branchId, quoteId: quote.id, division: quote.division, type: quote.division === "waescherei" ? "waeschevertrag" : "reinigungsvertrag", startsOn: a.contractStart ?? todayISO(), monthlyPrice: version.net, taxRate: items.find((i) => i.kind === "position")?.taxRate ?? "19", scope: items.filter((i) => i.kind === "position").map((i) => i.description).join("\n"), signedAt: new Date() }).returning(); contractId = c!.id;
  } else {
    const [o] = await tx.insert(orders).values({ number: await nextNumber(tx, "order", "A"), title: quote.title, customerId: quote.customerId, propertyId: quote.propertyId, branchId: quote.branchId, division: quote.division, quoteId: quote.id, quoteVersionId: version.id, leadId: quote.leadId, responsibleId: quote.responsibleId, status: "ungeplant", net: version.net, calculatedCost: version.internalCost, description: items.filter((i) => i.kind === "position").map((i) => `• ${i.description}`).join("\n") }).returning(); orderId = o!.id;
    // Gesamtrabatt auf Positionen verteilen; Rundungsdifferenz trägt die letzte Position
    const pos = items.filter((i) => i.kind === "position" || i.kind === "zuschlag"); const f = D(1).minus(D(version.discountPercent).div(100)); let rest = D(version.net);
    if (pos.length) await tx.insert(orderItems).values(pos.map((i, n) => { const net = n === pos.length - 1 ? rest : D(i.net).mul(f).toDecimalPlaces(2); rest = rest.minus(net); const disc = D(1).minus(D(1).minus(D(i.discountPercent).div(100)).mul(f)).mul(100); return { orderId: orderId!, position: n + 1, serviceId: i.serviceId, description: i.description, quantity: i.quantity, unit: i.unit, unitPrice: i.unitPrice, discountPercent: disc.toFixed(2), taxRate: i.taxRate, net: net.toFixed(2) }; }));
  }
  await tx.insert(quoteAcceptances).values({ quoteId: quote.id, versionId: version.id, acceptedByName: a.acceptedByName, channel: a.channel, signatureId: a.signatureId, orderId, contractId });
  await setQuoteStatus(tx, quote, version, "angenommen"); await tx.update(customers).set({ status: "aktiv" }).where(and(eq(customers.id, quote.customerId), eq(customers.status, "interessent")));
  if (quote.leadId) { await moveLeadTo(tx, quote.leadId, "gewonnen"); if (orderId) await tx.update(leads).set({ convertedOrderId: orderId, convertedAt: new Date() }).where(eq(leads.id, quote.leadId)); }
  await emit(tx, ctx, "quote.accepted", "quotes", quote.id, { orderId, contractId, title: quote.title, channel: a.channel }, `quote.accepted:${quote.id}`); if (orderId) await emit(tx, ctx, "order.created", "orders", orderId, { title: quote.title, division: quote.division }, `order.created:${orderId}`);
  return { orderId, contractId, repeated: false };
}

/** Direkte Umwandlung einer Anfrage. unique(lead_id) + Sperre ⇒ nie zwei Aufträge (T01). */
export async function convertLead(tx: Tx, ctx: Ctx, id: string) {
  const [l] = await tx.select().from(leads).where(eq(leads.id, id)).for("update"); if (!l) throw notFound("Anfrage"); if (l.convertedOrderId) return { orderId: l.convertedOrderId, repeated: true }; if (!l.customerId) throw new AppError("Bitte zuerst den Kunden zur Anfrage anlegen oder zuordnen.");
  if (l.propertyId) { const [p] = await tx.select().from(properties).where(eq(properties.id, l.propertyId)); if (p && p.customerId !== l.customerId) throw new AppError("Das Objekt gehört nicht zum gewählten Kunden."); }
  const [o] = await tx.insert(orders).values({ number: await nextNumber(tx, "order", "A"), title: l.title, customerId: l.customerId, propertyId: l.propertyId, branchId: l.branchId, division: l.division, leadId: l.id, responsibleId: l.responsibleId, description: l.description, status: "ungeplant" }).returning();
  await tx.update(leads).set({ convertedOrderId: o!.id, convertedAt: new Date() }).where(eq(leads.id, l.id)); await moveLeadTo(tx, l.id, "gewonnen"); await emit(tx, ctx, "order.created", "orders", o!.id, { title: l.title }, `order.created:${o!.id}`); return { orderId: o!.id, repeated: false };
}
export const versionsOf = (tx: Tx, quoteId: string) => tx.select().from(quoteVersions).where(eq(quoteVersions.quoteId, quoteId)).orderBy(desc(quoteVersions.version));
