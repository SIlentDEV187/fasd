import "server-only";
import { sql, sql as s, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { Scope } from "@/lib/permissions";
import type { Ctx } from "./context";

const uuids = (ids: string[]) => s`(${ids.length ? s.join(ids.map((i) => s`${i}::uuid`), s`, `) : s`null::uuid`})`;
/** Unterabfrage aller Mitarbeiter-IDs im Rechteumfang. Ohne verknüpften Mitarbeiter: leere Menge. */
export function employeesInScope(ctx: Ctx, scope: Scope): SQL {
  if (scope === "all") return sql`(select e.id from employees e)`;
  if (scope === "branch") return sql`(select e.id from employees e where e.branch_id in ${uuids(ctx.branchIds)})`;
  if (scope === "team") return sql`(select e.id from employees e where e.id = ${ctx.employeeId}::uuid or e.team_id in (select t.id from teams t where t.lead_employee_id = ${ctx.employeeId}::uuid))`;
  return sql`(select ${ctx.employeeId}::uuid)`;
}
/** Einsätze, denen Mitarbeiter im Umfang zugewiesen sind. */
export const appointmentsInScope = (ctx: Ctx, scope: Scope) => sql`(select a.appointment_id from assignments a where a.employee_id in ${employeesInScope(ctx, scope)})`;
export const byEmployee = (c: PgColumn) => (ctx: Ctx, scope: Scope) => sql`${c} in ${employeesInScope(ctx, scope)}`;
/** Niederlassungsgrenze über einen übergeordneten Datensatz (Tabelle mit branch_id). */
export const branchVia = (c: PgColumn, parent: "customers" | "properties" | "orders" | "vehicles" | "employees" | "laundry_orders" | "invoices" | "contracts" | "quotes" | "equipment", ctx: Ctx) => sql`(${c} is null or ${c} in (select p.id from ${sql.identifier(parent)} p where p.branch_id is null or p.branch_id in ${uuids(ctx.branchIds)}))`;
export const inBranches = (c: PgColumn, ctx: Ctx) => sql`(${c} is null or ${c} in ${uuids(ctx.branchIds)})`;
