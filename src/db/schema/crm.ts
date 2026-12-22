import { boolean, date, index, integer, jsonb, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { base, division, fk, money, ts } from "./_base";
import { branches } from "./org";

export const CUSTOMER_TYPES = ["privat", "geschaeft", "hausverwaltung", "immobilien", "hotel", "restaurant", "arztpraxis", "pflege", "oeffentlich", "gewerbe", "partner"] as const;

export const customers = pgTable("customers", {
  ...base(), number: text("number").notNull(), type: text("type", { enum: CUSTOMER_TYPES }).notNull().default("geschaeft"),
  companyName: text("company_name"), legalForm: text("legal_form"), salutation: text("salutation"), firstName: text("first_name"), lastName: text("last_name"),
  /** Anzeigename, serverseitig aus Firma bzw. Vor-/Nachname gebildet */
  displayName: text("display_name").notNull(),
  phone: text("phone"), mobile: text("mobile"), email: text("email"), website: text("website"),
  street: text("street"), zip: text("zip"), city: text("city"), country: text("country").notNull().default("DE"),
  vatId: text("vat_id"), leitwegId: text("leitweg_id"),
  paymentTermDays: integer("payment_term_days").notNull().default(14), paymentTerms: text("payment_terms"),
  /** § 13b UStG: nur mit gültigem Nachweis USt 1 TG und fachlicher Freigabe wirksam */
  reverseCharge: boolean("reverse_charge").notNull().default(false), reverseChargeProofUntil: date("reverse_charge_proof_until"), reverseChargeApprovedBy: uuid("reverse_charge_approved_by"),
  customerGroup: text("customer_group"), source: text("source"), responsibleId: uuid("responsible_id"), branchId: fk("branch_id", () => branches.id),
  divisions: text("divisions").array().notNull().default([]), internalNotes: text("internal_notes"),
  status: text("status", { enum: ["interessent", "aktiv", "inaktiv", "gesperrt"] }).notNull().default("aktiv"),
  mergedIntoId: uuid("merged_into_id"), dunningBlocked: boolean("dunning_blocked").notNull().default(false), satisfaction: integer("satisfaction"),
}, (t) => [unique().on(t.tenantId, t.number), index().on(t.tenantId, t.displayName), index().on(t.tenantId, t.email)]);

export const contacts = pgTable("contacts", {
  ...base(), salutation: text("salutation"), firstName: text("first_name"), lastName: text("last_name").notNull(), email: text("email"), phone: text("phone"), mobile: text("mobile"), notes: text("notes"),
});
/** n:m – ein Ansprechpartner kann mehreren Kunden mit unterschiedlichen Rollen zugeordnet sein. */
export const customerContacts = pgTable("customer_contacts", {
  ...base(), customerId: fk("customer_id", () => customers.id, "cascade").notNull(), contactId: fk("contact_id", () => contacts.id, "cascade").notNull(), role: text("role").notNull(), isPrimary: boolean("is_primary").notNull().default(false),
}, (t) => [unique().on(t.tenantId, t.customerId, t.contactId, t.role)]);

export const addresses = pgTable("addresses", {
  ...base(), customerId: fk("customer_id", () => customers.id, "cascade").notNull(), kind: text("kind", { enum: ["haupt", "rechnung", "lieferung"] }).notNull(),
  name: text("name"), addition: text("addition"), street: text("street").notNull(), zip: text("zip").notNull(), city: text("city").notNull(), country: text("country").notNull().default("DE"), email: text("email"), isDefault: boolean("is_default").notNull().default(false),
}, (t) => [index().on(t.tenantId, t.customerId)]);

export const customerTags = pgTable("customer_tags", {
  ...base(), customerId: fk("customer_id", () => customers.id, "cascade").notNull(), tag: text("tag").notNull(),
}, (t) => [unique().on(t.tenantId, t.customerId, t.tag)]);

export const pipelineStages = pgTable("pipeline_stages", {
  ...base(), name: text("name").notNull(), position: integer("position").notNull(), probability: integer("probability").notNull().default(0), kind: text("kind", { enum: ["offen", "gewonnen", "verloren"] }).notNull().default("offen"),
});

export const LEAD_SOURCES = ["website", "telefon", "email", "google_ads", "social_media", "empfehlung", "bestandskunde", "persoenlich", "manuell"] as const;
export const leads = pgTable("leads", {
  ...base(), number: text("number").notNull(), title: text("title").notNull(), customerId: fk("customer_id", () => customers.id), propertyId: uuid("property_id"),
  companyName: text("company_name"), contactName: text("contact_name"), email: text("email"), phone: text("phone"), street: text("street"), zip: text("zip"), city: text("city"),
  division: division().notNull(), description: text("description"), estimatedValue: money("estimated_value"), probability: integer("probability").notNull().default(10),
  priority: text("priority", { enum: ["niedrig", "normal", "hoch", "dringend"] }).notNull().default("normal"), source: text("source", { enum: LEAD_SOURCES }).notNull().default("manuell"),
  stageId: fk("stage_id", () => pipelineStages.id).notNull(), responsibleId: uuid("responsible_id"), branchId: fk("branch_id", () => branches.id),
  nextAction: text("next_action"), followUpAt: ts("follow_up_at"), lossReason: text("loss_reason"), convertedOrderId: uuid("converted_order_id"), convertedAt: ts("converted_at"), firstHandledAt: ts("first_handled_at"),
}, (t) => [unique().on(t.tenantId, t.number), index().on(t.tenantId, t.stageId)]);

/** Verkaufschance zu einem Bestandskunden (Cross-/Upselling), unabhängig von einer Erstanfrage. */
export const opportunities = pgTable("opportunities", {
  ...base(), customerId: fk("customer_id", () => customers.id).notNull(), leadId: fk("lead_id", () => leads.id), title: text("title").notNull(), division: division().notNull(), value: money("value"), expectedCloseOn: date("expected_close_on"), status: text("status", { enum: ["offen", "gewonnen", "verloren"] }).notNull().default("offen"), notes: text("notes"),
});

export const activities = pgTable("activities", {
  ...base(), customerId: fk("customer_id", () => customers.id), leadId: fk("lead_id", () => leads.id), kind: text("kind", { enum: ["anruf", "email", "besuch", "notiz", "system"] }).notNull(), subject: text("subject").notNull(), body: text("body"), occurredAt: ts("occurred_at").notNull().defaultNow(),
}, (t) => [index().on(t.tenantId, t.customerId, t.occurredAt)]);

/** Notizen zu beliebigen Datensätzen. */
export const notes = pgTable("notes", {
  ...base(), entityType: text("entity_type").notNull(), entityId: uuid("entity_id").notNull(), body: text("body").notNull(), pinned: boolean("pinned").notNull().default(false),
}, (t) => [index().on(t.tenantId, t.entityType, t.entityId)]);

export const tasks = pgTable("tasks", {
  ...base(), title: text("title").notNull(), description: text("description"), status: text("status", { enum: ["offen", "in_arbeit", "erledigt", "abgebrochen"] }).notNull().default("offen"),
  priority: text("priority", { enum: ["niedrig", "normal", "hoch", "dringend"] }).notNull().default("normal"), dueAt: ts("due_at"),
  assigneeId: uuid("assignee_id"), customerId: fk("customer_id", () => customers.id), entityType: text("entity_type"), entityId: uuid("entity_id"), kind: text("kind").notNull().default("aufgabe"),
  /** Verhindert, dass Automatisierungen dieselbe Aufgabe mehrfach anlegen */
  dedupeKey: text("dedupe_key"), completedAt: ts("completed_at"),
}, (t) => [unique().on(t.tenantId, t.dedupeKey), index().on(t.tenantId, t.status, t.dueAt)]);

export const messageTemplates = pgTable("message_templates", {
  ...base(), key: text("key").notNull(), name: text("name").notNull(), subject: text("subject").notNull(), body: text("body").notNull(), purpose: text("purpose", { enum: ["vertrag", "werbung"] }).notNull().default("vertrag"), active: boolean("active").notNull().default(true),
}, (t) => [unique().on(t.tenantId, t.key)]);

export const communicationLogs = pgTable("communication_logs", {
  ...base(), channel: text("channel", { enum: ["email", "telefon", "intern", "portal", "sms", "whatsapp"] }).notNull(), direction: text("direction", { enum: ["eingehend", "ausgehend", "intern"] }).notNull(),
  purpose: text("purpose", { enum: ["vertrag", "werbung"] }).notNull().default("vertrag"),
  status: text("status", { enum: ["entwurf", "freigabe_noetig", "freigegeben", "gesendet", "simuliert", "fehlgeschlagen", "erfasst", "verworfen"] }).notNull().default("erfasst"),
  customerId: fk("customer_id", () => customers.id), contactId: fk("contact_id", () => contacts.id), entityType: text("entity_type"), entityId: uuid("entity_id"),
  recipient: text("recipient"), subject: text("subject"), body: text("body"), templateKey: text("template_key"), attachmentIds: uuid("attachment_ids").array().notNull().default([]),
  approvedBy: uuid("approved_by"), sentAt: ts("sent_at"), error: text("error"), portalVisible: boolean("portal_visible").notNull().default(false), dedupeKey: text("dedupe_key"),
}, (t) => [index().on(t.tenantId, t.customerId, t.createdAt), unique().on(t.tenantId, t.dedupeKey)]);

export const consents = pgTable("consents", {
  ...base(), customerId: fk("customer_id", () => customers.id), contactId: fk("contact_id", () => contacts.id), channel: text("channel", { enum: ["email", "telefon", "sms", "whatsapp", "post"] }).notNull(), purpose: text("purpose").notNull(), wording: text("wording").notNull(), source: text("source").notNull(), grantedAt: ts("granted_at").notNull(), revokedAt: ts("revoked_at"),
});
/** Kontaktsperre/Werbewiderspruch. Normalisierter Wert, unabhängig vom Kundendatensatz – überlebt Import und Zusammenführung. */
export const suppressions = pgTable("suppressions", {
  ...base(), channel: text("channel", { enum: ["email", "telefon", "sms", "whatsapp", "post", "alle"] }).notNull(), value: text("value").notNull(), customerId: fk("customer_id", () => customers.id, "set null"), reason: text("reason").notNull(), receivedAt: ts("received_at").notNull().defaultNow(),
}, (t) => [unique().on(t.tenantId, t.channel, t.value)]);

export const savedViews = pgTable("saved_views", {
  ...base(), userId: uuid("user_id").notNull(), resource: text("resource").notNull(), name: text("name").notNull(), state: jsonb("state").$type<Record<string, unknown>>().notNull(),
}, (t) => [unique().on(t.tenantId, t.userId, t.resource, t.name)]);
