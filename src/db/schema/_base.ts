import { sql } from "drizzle-orm";
import { numeric, text, timestamp, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";

export const DIVISIONS = ["reinigung", "waescherei", "entruempelung"] as const;
export type Division = (typeof DIVISIONS)[number];

/** Spalten, die jede mandantenbezogene Tabelle besitzt. tenant_id wird aus dem Transaktionskontext befüllt. */
export const base = () => ({
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .default(sql`nullif(current_setting('app.tenant_id', true), '')::uuid`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid("created_by").default(sql`nullif(current_setting('app.user_id', true), '')::uuid`),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
});

export const fk = (name: string, target: () => AnyPgColumn, onDelete: "restrict" | "cascade" | "set null" = "restrict") =>
  uuid(name).references(target, { onDelete });

/** Geld: exakt, 2 Nachkommastellen. */
export const money = (name: string) => numeric(name, { precision: 14, scale: 2 });
/** Mengen, Flächen, Gewichte, Stunden, Stückpreise. */
export const qty = (name: string) => numeric(name, { precision: 14, scale: 3 });
export const pct = (name: string) => numeric(name, { precision: 6, scale: 2 });
export const ts = (name: string) => timestamp(name, { withTimezone: true });
export const division = (name = "division") => text(name, { enum: DIVISIONS });
