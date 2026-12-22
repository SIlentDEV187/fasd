import "server-only";
import { eq, isNull } from "drizzle-orm";
import { leads, quoteTemplates } from "@/db/schema";
import type { QuoteDraft } from "@/components/quote-editor";
import type { Ctx } from "@/lib/server/context";
import { can } from "@/lib/server/context";
import { withTenant } from "@/lib/server/db";
import { getSetting } from "@/lib/server/settings";
import { AppError } from "@/lib/errors";
import { getRow, resourceOr404 } from "@/lib/server/resource-service";
import { itemsOf, loadQuote } from "./service";
export const editorData = (ctx: Ctx, a: { id?: string; customerId?: string; propertyId?: string; leadId?: string; division?: string }) => withTenant(ctx, async (tx) => {
  const templates = await tx.select({ id: quoteTemplates.id, name: quoteTemplates.name, introText: quoteTemplates.introText, closingText: quoteTemplates.closingText, items: quoteTemplates.items }).from(quoteTemplates).where(isNull(quoteTemplates.archivedAt)); const calc = await getSetting(tx, "calc"); const margins = can(ctx, "margins:view");
  let initial: QuoteDraft = { customerId: a.customerId ?? null, propertyId: a.propertyId ?? null, leadId: a.leadId ?? null, division: a.division ?? "reinigung", title: "", target: "auftrag", introText: "", closingText: "", paymentTerms: "", validUntil: null, discountPercent: "0", calculationId: null, items: [] };
  if (a.id) { await getRow(tx, ctx, resourceOr404("angebote"), a.id); const { quote: q, version: v } = await loadQuote(tx, a.id); if (!["entwurf", "pruefung"].includes(v.status)) throw new AppError("Nur Entwürfe können bearbeitet werden.", 404); initial = { id: q.id, customerId: q.customerId, propertyId: q.propertyId, leadId: q.leadId, division: q.division, title: q.title, target: q.target, introText: v.introText ?? "", closingText: v.closingText ?? "", paymentTerms: v.paymentTerms ?? "", validUntil: v.validUntil, discountPercent: v.discountPercent, calculationId: v.calculationId, items: (await itemsOf(tx, v.id)).map((i) => ({ key: i.id, kind: i.kind, serviceId: i.serviceId, description: i.description, quantity: String(Number(i.quantity)), unit: i.unit, unitPrice: i.unitPrice, discountPercent: String(Number(i.discountPercent)), taxRate: String(Number(i.taxRate)), unitCost: margins ? i.unitCost : null })) }; }
  else if (a.leadId) { const [l] = await tx.select().from(leads).where(eq(leads.id, a.leadId)); if (l) initial = { ...initial, customerId: l.customerId, propertyId: l.propertyId, division: l.division, title: l.title }; }
  return { initial, templates, calc, margins, prices: can(ctx, "quotes:prices") };
});
