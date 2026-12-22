import { boolean, date, index, integer, jsonb, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { base, division, fk, money, pct, qty, ts } from "./_base";
import { branches } from "./org";
import { customers, leads } from "./crm";
import { properties } from "./objects";

export const UNITS = ["Std", "m²", "Stk", "Einsatz", "Monat", "kg", "Set", "m³", "t", "km", "Pauschal"] as const;

export const products = pgTable("products", { ...base(), number: text("number").notNull(), name: text("name").notNull(), description: text("description"), unit: text("unit", { enum: UNITS }).notNull().default("Stk"), price: money("price").notNull(), cost: money("cost"), taxRate: pct("tax_rate").notNull().default("19"), active: boolean("active").notNull().default(true) }, (t) => [unique().on(t.tenantId, t.number)]);
export const services = pgTable("services", {
  ...base(), number: text("number").notNull(), name: text("name").notNull(), division: division().notNull(), category: text("category"), description: text("description"), unit: text("unit", { enum: UNITS }).notNull().default("Std"), price: money("price").notNull(), cost: money("cost"), taxRate: pct("tax_rate").notNull().default("19"),
  /** m² pro Personenstunde */
  performanceRate: qty("performance_rate"), active: boolean("active").notNull().default(true),
}, (t) => [unique().on(t.tenantId, t.number)]);
export const priceLists = pgTable("price_lists", { ...base(), name: text("name").notNull(), customerId: fk("customer_id", () => customers.id), validFrom: date("valid_from").notNull(), validTo: date("valid_to") });
export const priceListItems = pgTable("price_list_items", { ...base(), priceListId: fk("price_list_id", () => priceLists.id, "cascade").notNull(), serviceId: fk("service_id", () => services.id), laundryItemId: uuid("laundry_item_id"), minQuantity: qty("min_quantity").notNull().default("0"), price: money("price").notNull() });

/** Kalkulation: Eingaben und Ergebnis werden unveränderlich mitgeführt. Interne Daten – niemals auf Kundendokumenten. */
export const calculations = pgTable("calculations", { ...base(), kind: text("kind", { enum: ["reinigung", "waescherei", "entruempelung"] }).notNull(), title: text("title").notNull(), leadId: fk("lead_id", () => leads.id), propertyId: fk("property_id", () => properties.id), input: jsonb("input").$type<Record<string, unknown>>().notNull(), result: jsonb("result").$type<Record<string, unknown>>().notNull(), totalCost: money("total_cost").notNull(), price: money("price").notNull() });

export const QUOTE_STATUS = ["entwurf", "pruefung", "freigegeben", "versendet", "angenommen", "abgelehnt", "abgelaufen", "ersetzt"] as const;
export const quotes = pgTable("quotes", {
  ...base(), number: text("number").notNull(), customerId: fk("customer_id", () => customers.id).notNull(), propertyId: fk("property_id", () => properties.id), leadId: fk("lead_id", () => leads.id), branchId: fk("branch_id", () => branches.id), division: division().notNull(),
  title: text("title").notNull(), currentVersion: integer("current_version").notNull().default(1), status: text("status", { enum: QUOTE_STATUS }).notNull().default("entwurf"),
  /** Bei Annahme: Auftrag oder Dauervertrag erzeugen */
  target: text("target", { enum: ["auftrag", "vertrag"] }).notNull().default("auftrag"), net: money("net").notNull().default("0"), gross: money("gross").notNull().default("0"), sentAt: ts("sent_at"), validUntil: date("valid_until"), responsibleId: uuid("responsible_id"),
}, (t) => [unique().on(t.tenantId, t.number), index().on(t.tenantId, t.status)]);
export const quoteVersions = pgTable("quote_versions", {
  ...base(), quoteId: fk("quote_id", () => quotes.id, "cascade").notNull(), version: integer("version").notNull(), status: text("status", { enum: QUOTE_STATUS }).notNull().default("entwurf"), introText: text("intro_text"), closingText: text("closing_text"), paymentTerms: text("payment_terms"), validUntil: date("valid_until"),
  discountPercent: pct("discount_percent").notNull().default("0"), net: money("net").notNull().default("0"), tax: money("tax").notNull().default("0"), gross: money("gross").notNull().default("0"), internalCost: money("internal_cost"), calculationId: fk("calculation_id", () => calculations.id), sentAt: ts("sent_at"), documentId: uuid("document_id"),
}, (t) => [unique().on(t.tenantId, t.quoteId, t.version)]);
export const quoteItems = pgTable("quote_items", {
  ...base(), versionId: fk("version_id", () => quoteVersions.id, "cascade").notNull(), position: integer("position").notNull(), kind: text("kind", { enum: ["position", "text", "zwischensumme", "zuschlag"] }).notNull().default("position"), serviceId: fk("service_id", () => services.id), productId: fk("product_id", () => products.id), description: text("description").notNull(), quantity: qty("quantity").notNull().default("1"), unit: text("unit").notNull().default("Pauschal"), unitPrice: money("unit_price").notNull().default("0"), discountPercent: pct("discount_percent").notNull().default("0"), taxRate: pct("tax_rate").notNull().default("19"), net: money("net").notNull().default("0"), unitCost: money("unit_cost"),
}, (t) => [index().on(t.tenantId, t.versionId)]);
/** Genau eine Annahme pro Angebot. */
export const quoteAcceptances = pgTable("quote_acceptances", { ...base(), quoteId: fk("quote_id", () => quotes.id).notNull(), versionId: fk("version_id", () => quoteVersions.id).notNull(), acceptedAt: ts("accepted_at").notNull().defaultNow(), acceptedByName: text("accepted_by_name").notNull(), channel: text("channel", { enum: ["intern", "portal", "schriftlich", "telefon"] }).notNull(), signatureId: uuid("signature_id"), orderId: uuid("order_id"), contractId: uuid("contract_id") }, (t) => [unique().on(t.tenantId, t.quoteId)]);
export const quoteTemplates = pgTable("quote_templates", { ...base(), name: text("name").notNull(), division: division().notNull(), introText: text("intro_text"), closingText: text("closing_text"), items: jsonb("items").$type<Array<Record<string, unknown>>>().notNull().default([]) });

export const contracts = pgTable("contracts", {
  ...base(), number: text("number").notNull(), title: text("title").notNull(), customerId: fk("customer_id", () => customers.id).notNull(), propertyId: fk("property_id", () => properties.id), branchId: fk("branch_id", () => branches.id), quoteId: fk("quote_id", () => quotes.id), division: division().notNull(), type: text("type", { enum: ["reinigungsvertrag", "waeschevertrag", "mietwaesche", "winterdienst", "rahmenvertrag", "sonstiges"] }).notNull().default("reinigungsvertrag"),
  startsOn: date("starts_on").notNull(), endsOn: date("ends_on"), minimumMonths: integer("minimum_months"), renewalMonths: integer("renewal_months"), noticePeriodDays: integer("notice_period_days").notNull().default(90),
  billingMode: text("billing_mode", { enum: ["pauschal", "einzeln"] }).notNull().default("pauschal"), monthlyPrice: money("monthly_price"), taxRate: pct("tax_rate").notNull().default("19"), billingInterval: text("billing_interval", { enum: ["monatlich", "quartalsweise", "halbjaehrlich", "jaehrlich"] }).notNull().default("monatlich"),
  scope: text("scope"), status: text("status", { enum: ["entwurf", "aktiv", "pausiert", "gekuendigt", "beendet"] }).notNull().default("entwurf"), pausedFrom: date("paused_from"), pausedTo: date("paused_to"), terminatedOn: date("terminated_on"), terminationReceivedOn: date("termination_received_on"), signedAt: ts("signed_at"), targetMargin: pct("target_margin"),
}, (t) => [unique().on(t.tenantId, t.number), index().on(t.tenantId, t.customerId)]);
/** Preis-/Leistungsstand ab Stichtag */
export const contractVersions = pgTable("contract_versions", { ...base(), contractId: fk("contract_id", () => contracts.id, "cascade").notNull(), version: integer("version").notNull(), effectiveFrom: date("effective_from").notNull(), monthlyPrice: money("monthly_price"), scope: text("scope"), reason: text("reason").notNull() }, (t) => [unique().on(t.tenantId, t.contractId, t.version), unique().on(t.tenantId, t.contractId, t.effectiveFrom)]);
