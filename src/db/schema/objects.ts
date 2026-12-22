import { boolean, date, index, integer, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { base, fk, qty, ts } from "./_base";
import { branches, employees } from "./org";
import { contacts, customers } from "./crm";

export const properties = pgTable("properties", {
  ...base(), number: text("number").notNull(), name: text("name").notNull(), customerId: fk("customer_id", () => customers.id).notNull(), branchId: fk("branch_id", () => branches.id),
  street: text("street").notNull(), zip: text("zip").notNull(), city: text("city").notNull(), state: text("state").notNull().default("BE"),
  managerId: fk("manager_id", () => employees.id), phone: text("phone"), buildingType: text("building_type"), totalArea: qty("total_area"), cleaningArea: qty("cleaning_area"), floorCount: integer("floor_count"), roomCount: integer("room_count"),
  parking: text("parking"), accessInfo: text("access_info"), cleaningTimes: text("cleaning_times"), safetyRules: text("safety_rules"), notes: text("notes"),
  status: text("status", { enum: ["aktiv", "inaktiv"] }).notNull().default("aktiv"),
}, (t) => [unique().on(t.tenantId, t.number), index().on(t.tenantId, t.customerId)]);

export const buildings = pgTable("buildings", { ...base(), propertyId: fk("property_id", () => properties.id, "cascade").notNull(), name: text("name").notNull(), notes: text("notes") });
export const floors = pgTable("floors", { ...base(), buildingId: fk("building_id", () => buildings.id, "cascade").notNull(), name: text("name").notNull(), level: integer("level").notNull().default(0) });
export const rooms = pgTable("rooms", {
  ...base(), propertyId: fk("property_id", () => properties.id, "cascade").notNull(), floorId: fk("floor_id", () => floors.id, "cascade"), number: text("number"), name: text("name").notNull(), area: qty("area"), flooring: text("flooring"), usage: text("usage"),
  interval: text("interval"), scope: text("scope"), targetMinutes: integer("target_minutes"), material: text("material"), notes: text("notes"),
}, (t) => [index().on(t.tenantId, t.propertyId)]);
export const surfaces = pgTable("surfaces", { ...base(), roomId: fk("room_id", () => rooms.id, "cascade").notNull(), name: text("name").notNull(), kind: text("kind"), area: qty("area") });

export const propertyContacts = pgTable("property_contacts", {
  ...base(), propertyId: fk("property_id", () => properties.id, "cascade").notNull(), contactId: fk("contact_id", () => contacts.id, "cascade").notNull(), role: text("role").notNull(), phoneOverride: text("phone_override"),
}, (t) => [unique().on(t.tenantId, t.propertyId, t.contactId, t.role)]);

/** Zugangs-/Alarmcodes: AES-256-GCM verschlüsselt, Klartext nur über Befehl access-codes.reveal (protokolliert, zeitlich begrenzt). */
export const accessCodes = pgTable("access_codes", {
  ...base(), propertyId: fk("property_id", () => properties.id, "cascade").notNull(), label: text("label").notNull(), kind: text("kind", { enum: ["zugang", "alarm", "schluesseltresor", "sonstiges"] }).notNull(), secretEnc: text("secret_enc").notNull(), hint: text("hint"),
});
export const accessCodeReads = pgTable("access_code_reads", { ...base(), accessCodeId: fk("access_code_id", () => accessCodes.id, "cascade").notNull(), userId: uuid("user_id").notNull(), appointmentId: uuid("appointment_id"), readAt: ts("read_at").notNull().defaultNow() });

export const keys = pgTable("keys", {
  ...base(), number: text("number").notNull(), propertyId: fk("property_id", () => properties.id).notNull(), description: text("description"), receivedOn: date("received_on"),
  status: text("status", { enum: ["im_bestand", "ausgegeben", "zurueckgegeben", "verloren", "gesperrt"] }).notNull().default("im_bestand"), holderId: fk("holder_id", () => employees.id), lostAt: ts("lost_at"), lossReport: text("loss_report"),
}, (t) => [unique().on(t.tenantId, t.number)]);
export const keyHandovers = pgTable("key_handovers", {
  ...base(), keyId: fk("key_id", () => keys.id).notNull(), direction: text("direction", { enum: ["empfang", "ausgabe", "ruecknahme", "rueckgabe_kunde", "verlust"] }).notNull(), employeeId: fk("employee_id", () => employees.id), counterpart: text("counterpart"), at: ts("at").notNull().defaultNow(), dueBackOn: date("due_back_on"), confirmedBy: text("confirmed_by"), signatureId: uuid("signature_id"), note: text("note"),
});

export const holidays = pgTable("holidays", { ...base(), day: date("day").notNull(), name: text("name").notNull(), state: text("state").notNull().default("DE") }, (t) => [unique().on(t.tenantId, t.day, t.state)]);
/** Betriebsferien/Kundenurlaub: keine Einsätze im Zeitraum */
export const propertyClosures = pgTable("property_closures", { ...base(), propertyId: fk("property_id", () => properties.id, "cascade"), customerId: fk("customer_id", () => customers.id, "cascade"), startsOn: date("starts_on").notNull(), endsOn: date("ends_on").notNull(), reason: text("reason"), allTenant: boolean("all_tenant").notNull().default(false) });
