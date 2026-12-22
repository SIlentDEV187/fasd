import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as s from "@/db/schema";
import { executeCommand } from "@/lib/server/command";
import { loadCtx, type Ctx } from "@/lib/server/context";
import { withTenant, type Tx } from "@/lib/server/db";
import { createTenant } from "@/lib/server/bootstrap";
import { save } from "@/lib/server/resource-service";
import { getCommand } from "@/modules/registry";
const COMPANY = { name: "Test GmbH", street: "Testweg 1", zip: "10115", city: "Berlin", country: "DE", phone: "030 23125000", email: "rechnung@test.example", taxNumber: "11/111/11111", vatId: "DE123456789", iban: "DE02120300000000202051", bic: "BYLADEM1001", bankName: "Testbank", contactName: "Test Kontakt" };
/** Frischer, vollständig isolierter Mandant je Testdatei/Test. Alle Zugriffe laufen über die eingeschränkte App-Rolle. */
export async function makeTenant() {
  const owner = new pg.Client({ connectionString: process.env.OWNER_DATABASE_URL }); await owner.connect(); const slug = `t${randomUUID().slice(0, 8)}`; const t = await createTenant(owner, { name: slug, slug, company: COMPANY, branch: { name: "Berlin", code: "BER", city: "Berlin", state: "BE" } });
  const user = async (role: string, extra: { employeeId?: string; customerId?: string; branchIds?: string[]; divisions?: string[] } = {}): Promise<Ctx> => { const userId = randomUUID(); await drizzle(owner, { schema: s }).transaction(async (tx) => { await tx.execute(sql`select set_config('app.tenant_id', ${t.tenantId}, true), set_config('app.user_id', ${t.systemUserId}, true)`); const [m] = await tx.insert(s.memberships).values({ userId, displayName: role, email: `${role}-${userId.slice(0, 6)}@${slug}.invalid`, ...extra }).returning(); await tx.insert(s.userRoles).values({ membershipId: m!.id, roleId: t.roleIds[role]! }); }); return (await loadCtx(userId, t.tenantId))!; };
  const gf = await user("geschaeftsfuehrung"); const db = <T,>(fn: (tx: Tx) => Promise<T>, ctx: Ctx = gf) => withTenant(ctx, fn);
  const customer = async (v: Record<string, unknown> = {}) => (await save(gf, "kunden", { companyName: `Kunde ${randomUUID().slice(0, 6)}`, type: "geschaeft", street: "Weg 1", zip: "10115", city: "Berlin", email: `k${randomUUID().slice(0, 6)}@test.invalid`, ...v })) as unknown as typeof s.customers.$inferSelect; const property = async (customerId: string, v: Record<string, unknown> = {}) => (await save(gf, "objekte", { name: "Objekt", customerId, street: "Weg 1", zip: "10115", city: "Berlin", ...v })) as unknown as typeof s.properties.$inferSelect; const employee = async (v: Record<string, unknown> = {}) => (await save(gf, "mitarbeiter", { firstName: "Test", lastName: randomUUID().slice(0, 6), ...v })) as unknown as typeof s.employees.$inferSelect; const vehicle = async (v: Record<string, unknown> = {}) => (await save(gf, "fahrzeuge", { plate: `B-T ${randomUUID().slice(0, 5)}`, manufacturer: "X", model: "Y", type: "transporter", ...v })) as unknown as typeof s.vehicles.$inferSelect;
  /** Auftrag mit einer Position, Status „ungeplant“ */
  const order = async (customerId: string, o: { division?: s.Division; propertyId?: string; price?: number; title?: string } = {}) => { const r = await save(gf, "auftraege", { title: o.title ?? "Testauftrag", customerId, propertyId: o.propertyId, division: o.division ?? "reinigung" }); await run("orders.setItems", gf, { id: r.id, items: [{ description: "Leistung", quantity: 1, unit: "Pauschal", unitPrice: o.price ?? 100 }] }); return r.id as string; };
  return { ...t, owner, gf, user, db, customer, property, employee, vehicle, order, close: () => owner.end() };
}
export type T = Awaited<ReturnType<typeof makeTenant>>;
export async function run<R = Record<string, unknown>>(name: string, ctx: Ctx, input: unknown, key?: string): Promise<R> { const c = getCommand(name); if (!c) throw new Error(`Befehl ${name} fehlt`); return executeCommand(c, ctx, input, { idempotencyKey: key }) as Promise<R>; }
/** Rechtekontext wie bei der nächsten Anfrage neu laden */
export const reload = (c: Ctx) => loadCtx(c.userId, c.tenantId);
