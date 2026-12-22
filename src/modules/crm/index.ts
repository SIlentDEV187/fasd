import { and, eq, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { activities, contacts, CUSTOMER_TYPES, customerContacts, customers, addresses, DIVISIONS, LEAD_SOURCES, leads, notes, opportunities, pipelineStages, suppressions, tasks } from "@/db/schema";
import { AppError, notFound } from "@/lib/errors";
import { options } from "@/lib/labels";
import { can } from "@/lib/server/context";
import { defineCommand, zId, zOptText, zText } from "@/lib/server/command";
import { rows, type Row, type Tx } from "@/lib/server/db";
import { emit } from "@/lib/server/events";
import { nextNumber } from "@/lib/server/numbering";
import { defineResource, type AnyTable } from "@/lib/server/resource";
import { branchVia } from "@/lib/server/scopes";
import type { ModuleDef } from "../types";

const T = (t: unknown) => t as AnyTable;
export const customerDisplayName = (v: Row) => String(v.companyName || [v.firstName, v.lastName].filter(Boolean).join(" ") || "").trim();
export const normPhone = (p?: string | null) => (p ?? "").replace(/[^\d+]/g, "").replace(/^00/, "+").replace(/^0/, "+49");
export const normEmail = (e?: string | null) => (e ?? "").trim().toLowerCase();

const kunden = defineResource({
  slug: "kunden", table: T(customers), permission: "customers", label: { one: "Kunde", many: "Kunden" }, titleField: "displayName", numbering: { key: "customer", prefix: "K" },
  columns: ["number", "displayName", "type", "divisions", "city", "phone", "status"], defaultSort: { field: "displayName", dir: "asc" }, statusField: "status", documents: true, notes: true,
  fields: [
    { name: "number", label: "Kundennummer", type: "text", readOnly: true }, { name: "displayName", label: "Name", type: "text", readOnly: true },
    { name: "type", label: "Kundentyp", type: "select", options: options(CUSTOMER_TYPES), required: true, default: "geschaeft", group: "Stammdaten", filter: true },
    { name: "status", label: "Status", type: "select", options: options(["interessent", "aktiv", "inaktiv", "gesperrt"]), default: "aktiv", required: true, group: "Stammdaten", badge: true, filter: true },
    { name: "companyName", label: "Firmenname", type: "text", group: "Stammdaten", help: "Bei Privatkunden leer lassen" }, { name: "legalForm", label: "Rechtsform", type: "text", group: "Stammdaten" },
    { name: "salutation", label: "Anrede", type: "text", group: "Stammdaten" }, { name: "firstName", label: "Vorname", type: "text", group: "Stammdaten" }, { name: "lastName", label: "Nachname", type: "text", group: "Stammdaten" },
    { name: "divisions", label: "Geschäftsbereiche", type: "multiselect", options: options(DIVISIONS), group: "Stammdaten", filter: true },
    { name: "phone", label: "Telefon", type: "phone", group: "Kontakt" }, { name: "mobile", label: "Mobil", type: "phone", group: "Kontakt" }, { name: "email", label: "E-Mail", type: "email", group: "Kontakt" }, { name: "website", label: "Webseite", type: "url", group: "Kontakt" },
    { name: "street", label: "Straße und Hausnummer", type: "text", group: "Anschrift" }, { name: "zip", label: "PLZ", type: "text", group: "Anschrift" }, { name: "city", label: "Ort", type: "text", group: "Anschrift" }, { name: "country", label: "Land (ISO)", type: "text", default: "DE", group: "Anschrift" },
    { name: "paymentTermDays", label: "Zahlungsziel", type: "integer", unit: "Tage", min: 0, max: 180, default: 14, group: "Abrechnung" }, { name: "paymentTerms", label: "Zahlungsbedingungen", type: "text", group: "Abrechnung" }, { name: "vatId", label: "Umsatzsteuer-ID", type: "text", group: "Abrechnung" }, { name: "leitwegId", label: "Leitweg-ID", type: "text", group: "Abrechnung", help: "Pflicht für Rechnungen an öffentliche Auftraggeber" },
    { name: "reverseCharge", label: "§ 13b UStG beantragt", type: "boolean", group: "Abrechnung", help: "Wirkt erst nach Freigabe durch die Buchhaltung und nur mit gültigem Nachweis USt 1 TG" }, { name: "reverseChargeProofUntil", label: "Nachweis USt 1 TG gültig bis", type: "date", group: "Abrechnung" },
    { name: "dunningBlocked", label: "Mahnsperre", type: "boolean", group: "Abrechnung" },
    { name: "customerGroup", label: "Kundengruppe", type: "text", group: "Zuordnung", filter: true }, { name: "source", label: "Herkunft", type: "select", options: options(LEAD_SOURCES), group: "Zuordnung" }, { name: "responsibleId", label: "Zuständig", type: "relation", relation: "benutzer", group: "Zuordnung", filter: true }, { name: "branchId", label: "Niederlassung", type: "relation", relation: "niederlassungen", group: "Zuordnung" }, { name: "satisfaction", label: "Zufriedenheit (1–5)", type: "integer", min: 1, max: 5, group: "Zuordnung" },
    { name: "internalNotes", label: "Interne Notizen", type: "textarea", full: true, group: "Zuordnung" }, { name: "createdAt", label: "Angelegt am", type: "datetime", readOnly: true },
  ],
  scope: () => undefined,
  prepare: ({ values, existing }) => {
    const v = { ...existing, ...values }; const displayName = customerDisplayName(v);
    if (!displayName) throw new AppError("Bitte prüfen Sie die Eingaben.", 422, { companyName: "Firmenname oder Nachname angeben", lastName: "Firmenname oder Nachname angeben" });
    // Freigabe der Steuerschuldumkehr verfällt bei jeder Änderung der Grundlage
    const reset = existing && ((values.reverseCharge !== undefined && values.reverseCharge !== existing.reverseCharge) || (values.reverseChargeProofUntil !== undefined && values.reverseChargeProofUntil !== existing.reverseChargeProofUntil));
    return { ...values, displayName, ...(values.email ? { email: normEmail(values.email as string) } : {}), ...(reset ? { reverseChargeApprovedBy: null } : {}) };
  },
  afterSave: async ({ ctx, tx, row, created }) => { if (created) await emit(tx, ctx, "customer.created", "customers", row.id as string); },
  related: [{ slug: "kundenkontakte", field: "customerId", label: "Ansprechpartner", create: true }, { slug: "adressen", field: "customerId", label: "Anschriften", create: true }, { slug: "objekte", field: "customerId", create: true }, { slug: "aktivitaeten", field: "customerId", create: true }, { slug: "angebote", field: "customerId", create: true }, { slug: "auftraege", field: "customerId" }, { slug: "vertraege", field: "customerId", create: true }, { slug: "einsaetze", field: "customerId", label: "Termine" }, { slug: "rechnungen", field: "customerId" }, { slug: "zahlungen", field: "customerId" }, { slug: "reklamationen", field: "customerId", create: true }, { slug: "kommunikation", field: "customerId", create: true }, { slug: "aufgaben", field: "customerId", create: true }],
  actions: (r, ctx) => [
    { command: "customers.advertisingObjection", label: "Werbewiderspruch erfassen", variant: "secondary", input: { id: r.id }, fields: [{ name: "reason", label: "Grund / Eingangsweg", type: "text", required: true }], confirm: "E-Mail und Telefon werden dauerhaft für Werbung gesperrt." },
    ...(r.reverseCharge && !r.reverseChargeApprovedBy && can(ctx, "invoices:approve") ? [{ command: "customers.approveReverseCharge", label: "§ 13b freigeben", variant: "primary" as const, input: { id: r.id }, confirm: "Liegt der Nachweis USt 1 TG vor und wurde er fachlich geprüft?" }] : []),
  ],
  quickFilters: [{ label: "Aktive", filters: { status: "aktiv" } }, { label: "Hausverwaltungen", filters: { type: "hausverwaltung" } }],
});

const ansprechpartner = defineResource({
  slug: "ansprechpartner", table: T(contacts), permission: "customers", shared: true, label: { one: "Ansprechpartner", many: "Ansprechpartner" }, titleField: "lastName", columns: ["firstName", "lastName", "email", "phone", "mobile"], defaultSort: { field: "lastName", dir: "asc" }, notes: true,
  fields: [{ name: "salutation", label: "Anrede", type: "text" }, { name: "firstName", label: "Vorname", type: "text" }, { name: "lastName", label: "Nachname", type: "text", required: true }, { name: "email", label: "E-Mail", type: "email" }, { name: "phone", label: "Telefon", type: "phone" }, { name: "mobile", label: "Mobil", type: "phone" }, { name: "notes", label: "Notizen", type: "textarea", full: true }],
  related: [{ slug: "kundenkontakte", field: "contactId", label: "Kundenzuordnungen", create: true }, { slug: "objektkontakte", field: "contactId", label: "Objektrollen", create: true }],
});
const kundenkontakte = defineResource({
  slug: "kundenkontakte", table: T(customerContacts), permission: "customers", label: { one: "Kundenzuordnung", many: "Kundenzuordnungen" }, titleField: "role", scope: (ctx) => branchVia(customerContacts.customerId, "customers", ctx),
  columns: ["contactId", "customerId", "role", "isPrimary"], fields: [{ name: "customerId", label: "Kunde", type: "relation", relation: "kunden", required: true, search: true }, { name: "contactId", label: "Ansprechpartner", type: "relation", relation: "ansprechpartner", required: true }, { name: "role", label: "Rolle", type: "text", required: true, help: "z. B. Hausverwalter, Buchhaltung, Objektbetreuer" }, { name: "isPrimary", label: "Hauptkontakt", type: "boolean" }],
});
const adressen = defineResource({
  slug: "adressen", table: T(addresses), permission: "customers", label: { one: "Anschrift", many: "Anschriften" }, titleField: "street", scope: (ctx) => branchVia(addresses.customerId, "customers", ctx), columns: ["kind", "name", "street", "zip", "city", "isDefault"],
  fields: [{ name: "customerId", label: "Kunde", type: "relation", relation: "kunden", required: true }, { name: "kind", label: "Art", type: "select", options: [{ value: "haupt", label: "Hauptanschrift" }, { value: "rechnung", label: "Rechnungsanschrift" }, { value: "lieferung", label: "Lieferanschrift" }], required: true, default: "rechnung" }, { name: "name", label: "Name (abweichend)", type: "text" }, { name: "addition", label: "Zusatz", type: "text" }, { name: "street", label: "Straße", type: "text", required: true }, { name: "zip", label: "PLZ", type: "text", required: true }, { name: "city", label: "Ort", type: "text", required: true }, { name: "country", label: "Land", type: "text", default: "DE" }, { name: "email", label: "E-Mail", type: "email" }, { name: "isDefault", label: "Standard", type: "boolean" }],
});

const interessenten = defineResource({
  slug: "interessenten", table: T(leads), permission: "leads", label: { one: "Anfrage", many: "Interessenten" }, titleField: "title", numbering: { key: "lead", prefix: "L" }, documents: true, notes: true, statusField: "stageId",
  columns: ["number", "title", "companyName", "division", "stageId", "estimatedValue", "priority", "followUpAt", "responsibleId"], sums: ["estimatedValue"],
  fields: [
    { name: "title", label: "Anliegen", type: "text", required: true, group: "Anfrage" }, { name: "division", label: "Geschäftsbereich", type: "select", options: options(DIVISIONS), required: true, group: "Anfrage", filter: true }, { name: "description", label: "Beschreibung", type: "textarea", full: true, group: "Anfrage" },
    { name: "customerId", label: "Bestehender Kunde", type: "relation", relation: "kunden", group: "Kontakt", search: true }, { name: "propertyId", label: "Objekt", type: "relation", relation: "objekte", group: "Kontakt" }, { name: "companyName", label: "Firma", type: "text", group: "Kontakt" }, { name: "contactName", label: "Name", type: "text", group: "Kontakt" }, { name: "email", label: "E-Mail", type: "email", group: "Kontakt" }, { name: "phone", label: "Telefon", type: "phone", group: "Kontakt" }, { name: "street", label: "Straße", type: "text", group: "Kontakt" }, { name: "zip", label: "PLZ", type: "text", group: "Kontakt" }, { name: "city", label: "Ort", type: "text", group: "Kontakt" },
    { name: "stageId", label: "Phase", type: "relation", relation: "phasen", readOnly: true, badge: true, filter: true }, { name: "estimatedValue", label: "Geschätzter Auftragswert", type: "money", group: "Vertrieb" }, { name: "probability", label: "Wahrscheinlichkeit", type: "integer", min: 0, max: 100, unit: "%", group: "Vertrieb", default: 10 }, { name: "priority", label: "Priorität", type: "select", options: options(["niedrig", "normal", "hoch", "dringend"]), default: "normal", badge: true, group: "Vertrieb", filter: true }, { name: "source", label: "Quelle", type: "select", options: options(LEAD_SOURCES), default: "manuell", group: "Vertrieb", filter: true }, { name: "responsibleId", label: "Verantwortlich", type: "relation", relation: "benutzer", group: "Vertrieb", filter: true }, { name: "nextAction", label: "Nächste Aktion", type: "text", group: "Vertrieb" }, { name: "followUpAt", label: "Wiedervorlage", type: "datetime", group: "Vertrieb", filter: true }, { name: "branchId", label: "Niederlassung", type: "relation", relation: "niederlassungen", group: "Vertrieb" },
    { name: "lossReason", label: "Verlustgrund", type: "text", readOnly: true }, { name: "convertedOrderId", label: "Auftrag", type: "relation", relation: "auftraege", readOnly: true },
  ],
  prepare: async ({ tx, values, existing }) => { if (existing) return values; const [s] = await tx.select().from(pipelineStages).where(isNull(pipelineStages.archivedAt)).orderBy(pipelineStages.position).limit(1); if (!s) throw new AppError("Es ist keine Vertriebspipeline eingerichtet."); return { ...values, stageId: s.id }; },
  afterSave: async ({ ctx, tx, row, created }) => { if (created) await emit(tx, ctx, "lead.created", "leads", row.id as string, { title: row.title, responsibleId: row.responsibleId, division: row.division }); },
  related: [{ slug: "aktivitaeten", field: "leadId", create: true }, { slug: "angebote", field: "leadId", create: true }, { slug: "einsaetze", field: "leadId", label: "Besichtigungen" }],
  actions: (r) => [
    { command: "leads.move", label: "Phase ändern", input: { id: r.id }, fields: [{ name: "stageId", label: "Neue Phase", type: "relation", relation: "phasen", required: true }, { name: "lossReason", label: "Verlustgrund (Pflicht bei Verlust)", type: "text" }] },
    ...(r.customerId ? [] : [{ command: "leads.createCustomer", label: "Als Kunde anlegen", variant: "primary" as const, input: { id: r.id }, redirect: "/kunden/{customerId}", success: "Kunde angelegt" }]),
    ...(r.customerId && !r.convertedOrderId ? [{ command: "leads.convertToOrder", label: "Direkt in Auftrag umwandeln", input: { id: r.id }, confirm: "Auftrag ohne Angebot anlegen?", redirect: "/auftraege/{orderId}" }] : []),
  ],
});
const phasen = defineResource({ slug: "phasen", table: T(pipelineStages), permission: "leads", writeAction: "manage", shared: true, label: { one: "Pipeline-Phase", many: "Pipeline-Phasen" }, titleField: "name", columns: ["position", "name", "probability", "kind"], defaultSort: { field: "position", dir: "asc" }, fields: [{ name: "name", label: "Bezeichnung", type: "text", required: true }, { name: "position", label: "Reihenfolge", type: "integer", required: true, min: 1 }, { name: "probability", label: "Wahrscheinlichkeit", type: "integer", unit: "%", min: 0, max: 100 }, { name: "kind", label: "Art", type: "select", options: options(["offen", "gewonnen", "verloren"]), required: true, default: "offen" }] });
const chancen = defineResource({ slug: "chancen", table: T(opportunities), permission: "leads", label: { one: "Verkaufschance", many: "Verkaufschancen" }, titleField: "title", scope: (ctx) => branchVia(opportunities.customerId, "customers", ctx), columns: ["title", "customerId", "division", "value", "expectedCloseOn", "status"], sums: ["value"], fields: [{ name: "title", label: "Titel", type: "text", required: true }, { name: "customerId", label: "Kunde", type: "relation", relation: "kunden", required: true, search: true }, { name: "division", label: "Geschäftsbereich", type: "select", options: options(DIVISIONS), required: true }, { name: "value", label: "Wert", type: "money" }, { name: "expectedCloseOn", label: "Erwarteter Abschluss", type: "date" }, { name: "status", label: "Status", type: "select", options: options(["offen", "gewonnen", "verloren"]), default: "offen", badge: true, filter: true }, { name: "notes", label: "Notizen", type: "textarea", full: true }] });
const aktivitaeten = defineResource({ slug: "aktivitaeten", table: T(activities), permission: "customers", label: { one: "Aktivität", many: "Aktivitäten" }, titleField: "subject", scope: (ctx) => branchVia(activities.customerId, "customers", ctx), columns: ["occurredAt", "kind", "subject", "customerId"], defaultSort: { field: "occurredAt", dir: "desc" }, fields: [{ name: "kind", label: "Art", type: "select", options: options(["anruf", "email", "besuch", "notiz"]), required: true, default: "anruf", filter: true }, { name: "occurredAt", label: "Zeitpunkt", type: "datetime" }, { name: "customerId", label: "Kunde", type: "relation", relation: "kunden", search: true }, { name: "leadId", label: "Anfrage", type: "relation", relation: "interessenten" }, { name: "subject", label: "Betreff", type: "text", required: true, full: true }, { name: "body", label: "Inhalt", type: "textarea", full: true }] });
const aufgaben = defineResource({
  slug: "aufgaben", table: T(tasks), permission: "tasks", label: { one: "Aufgabe", many: "Aufgaben" }, titleField: "title", columns: ["title", "status", "priority", "dueAt", "assigneeId", "customerId"], defaultSort: { field: "dueAt", dir: "asc" }, notes: true, statusField: "status",
  scope: (ctx, s) => (s === "own" || s === "team" ? sql`(${tasks.assigneeId} = ${ctx.userId}::uuid or ${tasks.createdBy} = ${ctx.userId}::uuid)` : sql`(${tasks.assigneeId} = ${ctx.userId}::uuid or ${branchVia(tasks.customerId, "customers", ctx)})`),
  fields: [{ name: "title", label: "Aufgabe", type: "text", required: true, full: true }, { name: "status", label: "Status", type: "select", options: options(["offen", "in_arbeit", "erledigt", "abgebrochen"]), default: "offen", badge: true, filter: true }, { name: "priority", label: "Priorität", type: "select", options: options(["niedrig", "normal", "hoch", "dringend"]), default: "normal", badge: true, filter: true }, { name: "dueAt", label: "Fällig", type: "datetime", filter: true }, { name: "assigneeId", label: "Zuständig", type: "relation", relation: "benutzer", filter: true }, { name: "customerId", label: "Kunde", type: "relation", relation: "kunden", search: true }, { name: "kind", label: "Art", type: "text", readOnly: true, filter: true }, { name: "description", label: "Beschreibung", type: "textarea", full: true }],
  prepare: ({ values }) => (values.status ? { ...values, completedAt: values.status === "erledigt" ? new Date() : null } : values), bulk: [{ command: "tasks.complete", label: "Erledigt" }],
  actions: (r) => (["offen", "in_arbeit"].includes(r.status as string) ? [{ command: "tasks.complete", label: "Als erledigt markieren", variant: "primary", input: { ids: [r.id] } }] : []), quickFilters: [{ label: "Offen", filters: { status: ["offen", "in_arbeit"] } }, { label: "Rückrufe", filters: { kind: "rueckruf", status: ["offen", "in_arbeit"] } }],
});

type LeadRow = typeof leads.$inferSelect;
async function lockLead(tx: Tx, id: string): Promise<LeadRow> { const [l] = await tx.select().from(leads).where(eq(leads.id, id)).for("update"); if (!l) throw notFound("Anfrage"); return l; }
export async function moveLeadTo(tx: Tx, id: string, kind: "gewonnen" | "verloren" | { name: string }) {
  const [s] = await tx.select().from(pipelineStages).where(typeof kind === "string" ? eq(pipelineStages.kind, kind) : eq(pipelineStages.name, kind.name)).limit(1);
  if (s) await tx.update(leads).set({ stageId: s.id, probability: s.probability, firstHandledAt: sql`coalesce(first_handled_at, now())` }).where(eq(leads.id, id));
}
/** Mögliche Dubletten – nur Hinweis, nie automatische Zusammenführung. */
export async function findDuplicates(tx: Tx, c: { id?: string; email?: string | null; phone?: string | null; mobile?: string | null; vatId?: string | null; displayName?: string | null; street?: string | null; zip?: string | null }) {
  const phones = [normPhone(c.phone), normPhone(c.mobile)].filter((p) => p.length > 6);
  const np = (col: string) => sql.raw(`regexp_replace(regexp_replace(regexp_replace(coalesce(${col},''),'[^0-9+]','','g'),'^00','+'),'^0','+49')`);
  return rows<{ id: string; number: string; display_name: string; city: string | null; email: string | null; phone: string | null; reasons: string[] }>(tx, sql`
    select * from (select id, number, display_name, city, email, phone, array_remove(array[
      case when ${normEmail(c.email)} <> '' and lower(email) = ${normEmail(c.email)} then 'E-Mail' end,
      case when ${np("phone")} = any(${sql.param(phones)}::text[]) or ${np("mobile")} = any(${sql.param(phones)}::text[]) then 'Telefonnummer' end,
      case when ${c.vatId ?? ""} <> '' and replace(vat_id, ' ', '') = replace(${c.vatId ?? ""}, ' ', '') then 'Umsatzsteuer-ID' end,
      case when ${c.displayName ?? ""} <> '' and similarity(lower(display_name), lower(${c.displayName ?? ""})) > 0.6 then 'Name' end,
      case when ${c.street ?? ""} <> '' and lower(street) = lower(${c.street ?? ""}) and zip = ${c.zip ?? ""} then 'Anschrift' end], null) as reasons
    from customers where merged_into_id is null and archived_at is null and id is distinct from ${c.id ?? null}::uuid) x where cardinality(reasons) > 0 order by cardinality(reasons) desc limit 20`);
}
const MERGE_REFS = ["contacts", "properties", "leads", "opportunities", "activities", "tasks", "communication_logs", "consents", "suppressions", "price_lists", "quotes", "contracts", "orders", "recurring_schedules", "appointments", "complaints", "laundry_orders", "laundry_deliveries", "clearance_projects", "billable_items", "payments", "documents", "property_closures", "addresses"];

const commands = [
  defineCommand({ name: "leads.move", title: "Phase ändern", permission: "leads:edit", input: z.object({ id: zId, stageId: zId, lossReason: zOptText(500) }), run: async ({ tx, ctx, input }) => {
    const l = await lockLead(tx, input.id); const [s] = await tx.select().from(pipelineStages).where(eq(pipelineStages.id, input.stageId)); if (!s) throw notFound("Phase");
    if (s.kind === "verloren" && !input.lossReason) throw new AppError("Bitte prüfen Sie die Eingaben.", 422, { lossReason: "Ein Verlustgrund ist erforderlich" });
    await tx.update(leads).set({ stageId: s.id, probability: s.probability, lossReason: s.kind === "verloren" ? input.lossReason : null, firstHandledAt: l.firstHandledAt ?? new Date() }).where(eq(leads.id, l.id));
    await emit(tx, ctx, s.kind === "offen" ? "lead.moved" : s.kind === "gewonnen" ? "lead.won" : "lead.lost", "leads", l.id, { stage: s.name }); return { id: l.id };
  } }),
  defineCommand({ name: "leads.createCustomer", title: "Kunde aus Anfrage anlegen", permission: "customers:create", input: z.object({ id: zId }), run: async ({ tx, ctx, input }) => {
    const l = await lockLead(tx, input.id); if (l.customerId) return { customerId: l.customerId };
    const parts = (l.contactName ?? "").trim().split(/\s+/); const lastName = parts.pop() || null; const displayName = l.companyName || l.contactName; if (!displayName) throw new AppError("Die Anfrage enthält weder Firma noch Namen.");
    const [c] = await tx.insert(customers).values({ number: await nextNumber(tx, "customer", "K"), type: l.companyName ? "geschaeft" : "privat", companyName: l.companyName, firstName: parts.join(" ") || null, lastName, displayName, email: l.email ? normEmail(l.email) : null, phone: l.phone, street: l.street, zip: l.zip, city: l.city, source: l.source, divisions: [l.division], branchId: l.branchId, responsibleId: l.responsibleId, status: "interessent" }).returning();
    await tx.update(leads).set({ customerId: c!.id, firstHandledAt: l.firstHandledAt ?? new Date() }).where(eq(leads.id, l.id)); await emit(tx, ctx, "customer.created", "customers", c!.id); return { customerId: c!.id };
  } }),
  defineCommand({ name: "customers.duplicates", title: "Dubletten prüfen", permission: "customers:view", input: z.object({ id: zId.optional(), email: zOptText(), phone: zOptText(), mobile: zOptText(), vatId: zOptText(), displayName: zOptText(), street: zOptText(), zip: zOptText() }), run: ({ tx, input }) => findDuplicates(tx, input) }),
  defineCommand({ name: "customers.merge", title: "Kunden zusammenführen", permission: "customers:archive", input: z.object({ targetId: zId, sourceId: zId, takeFields: z.array(z.enum(["phone", "mobile", "email", "website", "street", "zip", "city", "vatId", "leitwegId", "internalNotes", "legalForm", "customerGroup"])).default([]), confirm: z.literal(true, "Bitte ausdrücklich bestätigen") }), run: async ({ tx, ctx, input }) => {
    if (input.targetId === input.sourceId) throw new AppError("Bitte zwei verschiedene Kunden wählen.");
    const list = await tx.select().from(customers).where(or(eq(customers.id, input.targetId), eq(customers.id, input.sourceId))).for("update"); const target = list.find((c) => c.id === input.targetId); const source = list.find((c) => c.id === input.sourceId);
    if (!target || !source || source.mergedIntoId || target.mergedIntoId) throw new AppError("Einer der Kunden ist nicht verfügbar oder bereits zusammengeführt.");
    // Ausgestellte Rechnungen bleiben unangetastet am alten Datensatz und werden in der Akte über merged_into_id mit angezeigt.
    for (const t of MERGE_REFS.filter((x) => x !== "contacts")) await tx.execute(sql`update ${sql.identifier(t)} set customer_id = ${target.id} where customer_id = ${source.id}`);
    await tx.execute(sql`update invoices set customer_id = ${target.id} where customer_id = ${source.id} and status = 'entwurf'`);
    await tx.execute(sql`update customer_contacts cc set customer_id = ${target.id} where customer_id = ${source.id} and not exists (select 1 from customer_contacts x where x.customer_id = ${target.id} and x.contact_id = cc.contact_id and x.role = cc.role)`);
    await tx.execute(sql`update customer_tags ct set customer_id = ${target.id} where customer_id = ${source.id} and not exists (select 1 from customer_tags x where x.customer_id = ${target.id} and x.tag = ct.tag)`);
    await tx.execute(sql`update rental_textiles rt set customer_id = ${target.id} where customer_id = ${source.id} and not exists (select 1 from rental_textiles x where x.customer_id = ${target.id} and x.laundry_item_id = rt.laundry_item_id)`);
    const take = Object.fromEntries(input.takeFields.filter((f) => source[f]).map((f) => [f, source[f]])); await tx.update(customers).set({ ...take, dunningBlocked: target.dunningBlocked || source.dunningBlocked, divisions: [...new Set([...target.divisions, ...source.divisions])] }).where(eq(customers.id, target.id));
    await tx.update(customers).set({ mergedIntoId: target.id, status: "inaktiv", archivedAt: new Date() }).where(eq(customers.id, source.id)); await tx.insert(activities).values({ customerId: target.id, kind: "system", subject: `Zusammengeführt mit ${source.number} ${source.displayName}` }); await emit(tx, ctx, "customer.merged", "customers", target.id, { sourceId: source.id }); return { id: target.id };
  } }),
  defineCommand({ name: "customers.advertisingObjection", title: "Werbewiderspruch erfassen", permission: "customers:edit", input: z.object({ id: zId, reason: zText(500) }), run: async ({ tx, input }) => {
    const [c] = await tx.select().from(customers).where(eq(customers.id, input.id)); if (!c) throw notFound("Kunde"); const v = [...(c.email ? [{ channel: "email" as const, value: normEmail(c.email) }] : []), ...[c.phone, c.mobile].filter(Boolean).map((p) => ({ channel: "telefon" as const, value: normPhone(p) }))]; if (!v.length) throw new AppError("Der Kunde hat keine Kontaktdaten, die gesperrt werden könnten.");
    await tx.insert(suppressions).values(v.map((x) => ({ ...x, customerId: c.id, reason: input.reason }))).onConflictDoNothing(); await tx.execute(sql`update consents set revoked_at = now() where customer_id = ${c.id} and revoked_at is null`); return { count: v.length };
  } }),
  defineCommand({ name: "customers.approveReverseCharge", title: "§ 13b UStG freigeben", permission: "invoices:approve", input: z.object({ id: zId }), run: async ({ tx, ctx, input }) => {
    const [c] = await tx.select().from(customers).where(eq(customers.id, input.id)); if (!c) throw notFound("Kunde"); if (!c.reverseChargeProofUntil || c.reverseChargeProofUntil < new Date().toISOString().slice(0, 10)) throw new AppError("Es liegt kein gültiger Nachweis USt 1 TG vor."); await tx.update(customers).set({ reverseChargeApprovedBy: ctx.userId }).where(eq(customers.id, c.id)); return { id: c.id };
  } }),
  defineCommand({ name: "tasks.complete", title: "Aufgaben erledigen", permission: "tasks:edit", input: z.object({ ids: z.array(zId).min(1).max(200) }), run: async ({ tx, ctx, input, scope }) => { const r = await tx.update(tasks).set({ status: "erledigt", completedAt: new Date() }).where(and(sql`${tasks.id} = any(${sql.param(input.ids)}::uuid[])`, ne(tasks.status, "erledigt"), scope === "all" || scope === "branch" ? undefined : or(eq(tasks.assigneeId, ctx.userId), eq(tasks.createdBy, ctx.userId)))).returning({ id: tasks.id }); return { count: r.length }; } }),
  defineCommand({ name: "notes.add", title: "Notiz hinzufügen", permission: null, input: z.object({ resource: z.string(), entityId: zId, body: zText(5000), pinned: z.boolean().default(false) }), run: async ({ tx, ctx, input }) => {
    const { getRow, resourceOr404 } = await import("@/lib/server/resource-service"); const d = resourceOr404(input.resource); if (!d.notes) throw new AppError("Notizen sind hier nicht vorgesehen."); await getRow(tx, ctx, d, input.entityId); const { getTableName } = await import("drizzle-orm"); await tx.insert(notes).values({ entityType: getTableName(d.table), entityId: input.entityId, body: input.body, pinned: input.pinned }); return { ok: true };
  } }),
  /** CSV-Import: aktualisiert über E-Mail, legt sonst neu an. Werbesperren (suppressions) werden nie verändert. */
  defineCommand({ name: "customers.import", title: "Kunden importieren", permission: "customers:create", input: z.object({ rows: z.array(z.object({ companyName: zOptText(300), firstName: zOptText(200), lastName: zOptText(200), email: z.union([z.literal(""), z.email()]).nullish(), phone: zOptText(40), street: zOptText(300), zip: zOptText(10), city: zOptText(200), type: z.enum(CUSTOMER_TYPES).catch("geschaeft") })).min(1).max(2000), updateExisting: z.boolean().default(false) }), run: async ({ tx, input }) => {
    let created = 0, updated = 0, skipped = 0;
    for (const r of input.rows) { const displayName = customerDisplayName(r); if (!displayName) { skipped++; continue; } const email = r.email ? normEmail(r.email) : null; const [ex] = email ? await tx.select().from(customers).where(and(eq(customers.email, email), isNull(customers.archivedAt))) : []; if (ex) { if (input.updateExisting) { await tx.update(customers).set({ phone: r.phone ?? ex.phone, street: r.street ?? ex.street, zip: r.zip ?? ex.zip, city: r.city ?? ex.city }).where(eq(customers.id, ex.id)); updated++; } else skipped++; continue; } await tx.insert(customers).values({ ...r, email, displayName, number: await nextNumber(tx, "customer", "K") }); created++; }
    return { created, updated, skipped };
  } }),
];
export const crmModule: ModuleDef = { resources: [kunden, ansprechpartner, kundenkontakte, adressen, interessenten, phasen, chancen, aktivitaeten, aufgaben], commands };
