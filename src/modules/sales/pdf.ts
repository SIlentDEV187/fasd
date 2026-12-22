import "server-only";
import { eq } from "drizzle-orm";
import { customers, properties } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { fmtDate, todayISO } from "@/lib/format";
import { totals } from "@/lib/money";
import type { Ctx } from "@/lib/server/context";
import type { Tx } from "@/lib/server/db";
import { renderLetter, type LetterLine } from "@/lib/server/pdf";
import { getSetting } from "@/lib/server/settings";
import { storeDocument } from "@/lib/server/storage";
import { itemsOf, loadQuote } from "./service";

export async function quotePdfBuffer(tx: Tx, id: string) {
  const { quote, version } = await loadQuote(tx, id); const company = await getSetting(tx, "company"); if (!company) throw new AppError("Bitte zuerst die Firmendaten in den Einstellungen hinterlegen."); const [c] = await tx.select().from(customers).where(eq(customers.id, quote.customerId)); const [p] = quote.propertyId ? await tx.select().from(properties).where(eq(properties.id, quote.propertyId)) : []; const items = await itemsOf(tx, version.id);
  let n = 0; const lines: LetterLine[] = items.map((i) => ({ pos: i.kind === "position" || i.kind === "zuschlag" ? String(++n) : undefined, description: i.description, quantity: i.quantity, unit: i.unit, unitPrice: i.unitPrice, discountPercent: i.discountPercent, net: i.net, kind: i.kind }));
  const t = totals(items.filter((i) => i.kind === "position" || i.kind === "zuschlag"), { discountPercent: version.discountPercent });
  const buffer = await renderLetter({ title: "Angebot", number: quote.number, company, recipient: [c!.displayName, c!.companyName && c!.lastName ? [c!.salutation, c!.firstName, c!.lastName].filter(Boolean).join(" ") : "", c!.street ?? "", [c!.zip, c!.city].filter(Boolean).join(" ")], meta: [["Datum", fmtDate(version.sentAt ?? todayISO())], ["Kundennummer", c!.number], ["Version", String(version.version)], ["Gültig bis", fmtDate(version.validUntil)], ...(p ? [["Objekt", p.name] as [string, string]] : [])], intro: version.introText || `${quote.title}\n\nvielen Dank für Ihre Anfrage. Gerne bieten wir Ihnen folgende Leistungen an:`, lines, sums: { net: t.net, taxes: t.taxes, gross: t.gross }, discountPercent: version.discountPercent, closing: [quote.target === "vertrag" ? "Die genannten Preise verstehen sich je Monat." : null, version.paymentTerms, version.closingText || "Wir freuen uns auf Ihren Auftrag."] });
  return { buffer, quote, version };
}
export async function renderQuotePdf(tx: Tx, ctx: Ctx, id: string) { const { buffer, quote, version } = await quotePdfBuffer(tx, id); const d = await storeDocument(tx, ctx, { title: `Angebot ${quote.number} (Version ${version.version})`, type: "angebot", fileName: `Angebot-${quote.number}-v${version.version}.pdf`, data: buffer, entityType: "quotes", entityId: quote.id, customerId: quote.customerId, folder: "/Angebote", portalVisible: true, locked: true, retentionYears: 6 }); return d.id; }
