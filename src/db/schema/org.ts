import { boolean, date, index, integer, jsonb, pgTable, text, time, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { base, division, fk, money, qty, ts } from "./_base";

/** Mandant. Zugriff nur auf die eigene Zeile (RLS auf id). */
export const tenants = pgTable("tenants", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  systemUserId: uuid("system_user_id").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const branches = pgTable("branches", {
  ...base(), name: text("name").notNull(), code: text("code").notNull(), street: text("street"), zip: text("zip"), city: text("city"),
  state: text("state").notNull().default("BE"), phone: text("phone"), email: text("email"),
}, (t) => [unique().on(t.tenantId, t.code)]);

export const departments = pgTable("departments", {
  ...base(), name: text("name").notNull(), division: division(), branchId: fk("branch_id", () => branches.id),
});

/** Mitgliedschaft: verbindet eine Anmeldeidentität (auth.user) mit einem Mandanten. */
export const memberships = pgTable("memberships", {
  ...base(), userId: uuid("user_id").notNull(), displayName: text("display_name").notNull(), email: text("email").notNull(),
  status: text("status", { enum: ["active", "suspended", "revoked"] }).notNull().default("active"),
  isSystem: boolean("is_system").notNull().default(false),
  /** Leere Listen bedeuten: keine zusätzliche Einschränkung. */
  branchIds: uuid("branch_ids").array().notNull().default([]),
  divisions: text("divisions").array().notNull().default([]),
  employeeId: uuid("employee_id"), customerId: uuid("customer_id"),
}, (t) => [unique().on(t.tenantId, t.userId), index().on(t.userId)]);

export const roles = pgTable("roles", {
  ...base(), key: text("key").notNull(), name: text("name").notNull(), description: text("description"), isStandard: boolean("is_standard").notNull().default(false),
}, (t) => [unique().on(t.tenantId, t.key)]);

export const SCOPES = ["all", "branch", "team", "own"] as const;
/** Rechte einer Rolle, z. B. permission="customers:view", scope="own". */
export const permissions = pgTable("permissions", {
  ...base(), roleId: fk("role_id", () => roles.id, "cascade").notNull(), permission: text("permission").notNull(),
  scope: text("scope", { enum: SCOPES }).notNull().default("all"),
}, (t) => [unique().on(t.tenantId, t.roleId, t.permission)]);

export const userRoles = pgTable("user_roles", {
  ...base(), membershipId: fk("membership_id", () => memberships.id, "cascade").notNull(), roleId: fk("role_id", () => roles.id, "cascade").notNull(),
}, (t) => [unique().on(t.tenantId, t.membershipId, t.roleId)]);

export const invitations = pgTable("invitations", {
  ...base(), email: text("email").notNull(), displayName: text("display_name").notNull(), roleId: fk("role_id", () => roles.id).notNull(),
  employeeId: uuid("employee_id"), customerId: uuid("customer_id"), tokenHash: text("token_hash").notNull().unique(),
  expiresAt: ts("expires_at").notNull(), acceptedAt: ts("accepted_at"), revokedAt: ts("revoked_at"),
});

export const teams = pgTable("teams", {
  ...base(), name: text("name").notNull(), division: division(), branchId: fk("branch_id", () => branches.id), leadEmployeeId: uuid("lead_employee_id"), color: text("color"),
});

export const workingTimeModels = pgTable("working_time_models", {
  ...base(), name: text("name").notNull(), weeklyHours: qty("weekly_hours").notNull(),
  /** Sollstunden je Wochentag, Index 0 = Montag */
  dailyHours: jsonb("daily_hours").$type<number[]>().notNull().default([8, 8, 8, 8, 8, 0, 0]),
});

export const employees = pgTable("employees", {
  ...base(), number: text("number").notNull(), firstName: text("first_name").notNull(), lastName: text("last_name").notNull(),
  email: text("email"), phone: text("phone"), mobile: text("mobile"), street: text("street"), zip: text("zip"), city: text("city"),
  hiredOn: date("hired_on"), leftOn: date("left_on"),
  employmentType: text("employment_type", { enum: ["vollzeit", "teilzeit", "minijob", "aushilfe", "subunternehmer"] }).notNull().default("vollzeit"),
  division: division(), position: text("position"), teamId: fk("team_id", () => teams.id, "set null"), branchId: fk("branch_id", () => branches.id),
  weeklyHours: qty("weekly_hours"), workingTimeModelId: fk("working_time_model_id", () => workingTimeModels.id), vacationDays: qty("vacation_days").default("28"),
  licenseClasses: text("license_classes").array().notNull().default([]), workwear: text("workwear"),
  status: text("status", { enum: ["aktiv", "inaktiv", "ausgeschieden"] }).notNull().default("aktiv"),
}, (t) => [unique().on(t.tenantId, t.number), index().on(t.tenantId, t.teamId)]);

/** Vertrauliche Personaldaten: eigenes Recht employees_confidential:* */
export const employeeConfidential = pgTable("employee_confidential", {
  ...base(), employeeId: fk("employee_id", () => employees.id, "cascade").notNull(),
  hourlyWage: money("hourly_wage"), fullCostRate: money("full_cost_rate"), birthDate: date("birth_date"),
  taxIdEnc: text("tax_id_enc"), socialSecurityEnc: text("social_security_enc"), ibanEnc: text("iban_enc"), notes: text("notes"),
}, (t) => [unique().on(t.tenantId, t.employeeId)]);

export const employeeDocuments = pgTable("employee_documents", {
  ...base(), employeeId: fk("employee_id", () => employees.id, "cascade").notNull(), documentId: uuid("document_id").notNull(), kind: text("kind").notNull(), validUntil: date("valid_until"),
});

export const qualifications = pgTable("qualifications", {
  ...base(), employeeId: fk("employee_id", () => employees.id, "cascade").notNull(),
  kind: text("kind", { enum: ["maschinenbedienung", "arbeitsschutz", "hygiene", "erste_hilfe", "fuehrerschein", "objektunterweisung", "gefahrstoff", "sonstiges"] }).notNull(),
  name: text("name").notNull(), propertyId: uuid("property_id"), acquiredOn: date("acquired_on"), validUntil: date("valid_until"), documentId: uuid("document_id"),
}, (t) => [index().on(t.tenantId, t.employeeId)]);

/** Abwesenheit ohne Diagnosen (Datenminimierung, Art. 9 DSGVO). */
export const absences = pgTable("absences", {
  ...base(), employeeId: fk("employee_id", () => employees.id, "cascade").notNull(),
  kind: text("kind", { enum: ["urlaub", "nicht_verfuegbar", "schulung", "unbezahlt", "sonstiges"] }).notNull(),
  startsOn: date("starts_on").notNull(), endsOn: date("ends_on").notNull(), leaveRequestId: uuid("leave_request_id"), note: text("note"),
}, (t) => [index().on(t.tenantId, t.employeeId, t.startsOn)]);

export const leaveRequests = pgTable("leave_requests", {
  ...base(), employeeId: fk("employee_id", () => employees.id, "cascade").notNull(), startsOn: date("starts_on").notNull(), endsOn: date("ends_on").notNull(),
  days: qty("days").notNull(), substituteId: fk("substitute_id", () => employees.id), reason: text("reason"),
  status: text("status", { enum: ["beantragt", "genehmigt", "abgelehnt", "zurueckgezogen"] }).notNull().default("beantragt"),
  decidedBy: uuid("decided_by"), decidedAt: ts("decided_at"), decisionNote: text("decision_note"),
});

export const shifts = pgTable("shifts", {
  ...base(), employeeId: fk("employee_id", () => employees.id, "cascade").notNull(), day: date("day").notNull(), startsAt: time("starts_at").notNull(), endsAt: time("ends_at").notNull(), breakMinutes: integer("break_minutes").notNull().default(0),
}, (t) => [uniqueIndex().on(t.tenantId, t.employeeId, t.day, t.startsAt)]);
