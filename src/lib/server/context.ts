import "server-only";
import { and, eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { sql } from "drizzle-orm";
import { memberships, permissions, roles, userRoles } from "@/db/schema";
import { AppError, forbidden } from "@/lib/errors";
import type { Permission, Scope } from "@/lib/permissions";
import { auth } from "./auth";
import { rawDb, withTenant } from "./db";

export const TENANT_COOKIE = "bz_mandant";
export const FILTER_COOKIE = "bz_filter";

/** Verifizierter Zugriffskontext. Wird bei jeder Anfrage neu aus der Datenbank gebildet ⇒ Rechteentzug wirkt sofort. */
export interface Ctx {
  userId: string; tenantId: string; tenantName: string; membershipId: string; displayName: string; email: string;
  employeeId: string | null; customerId: string | null; branchIds: string[]; divisions: string[]; roles: string[]; roleNames: string[];
  grants: Map<string, Scope>; isSystem: boolean; depth: number; twoFactor?: boolean; context?: string;
  /** Aktive UI-Filter (Standort-/Bereichsauswahl), schränken Listen zusätzlich ein */
  ui: { branchId?: string; division?: string };
}
const RANK: Record<Scope, number> = { own: 0, team: 1, branch: 2, all: 3 };

export function scopeOf(ctx: Ctx, p: Permission): Scope | null {
  const [r, a] = p.split(":");
  let best: Scope | null = null;
  for (const k of ["*:*", `${r}:*`, `*:${a}`, p]) { const s = ctx.grants.get(k); if (s && (!best || RANK[s] > RANK[best])) best = s; }
  return best;
}
export const can = (ctx: Ctx, p: Permission) => scopeOf(ctx, p) !== null;
export function assertCan(ctx: Ctx, p: Permission): Scope { const s = scopeOf(ctx, p); if (!s) throw forbidden(); return s; }

export async function loadCtx(userId: string, tenantId: string): Promise<Ctx | null> {
  return withTenant({ userId, tenantId }, async (tx) => {
    const [m] = await tx.select().from(memberships).where(and(eq(memberships.userId, userId), eq(memberships.status, "active")));
    if (!m) return null;
    const [t] = (await tx.execute(sql`select name from tenants where id = ${tenantId}`)).rows as Array<{ name: string }>;
    const gs = await tx.select({ p: permissions.permission, s: permissions.scope, role: roles.key, roleName: roles.name }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId)).leftJoin(permissions, eq(permissions.roleId, roles.id)).where(eq(userRoles.membershipId, m.id));
    const grants = new Map<string, Scope>();
    for (const g of gs) if (g.p && g.s) { const cur = grants.get(g.p); if (!cur || RANK[g.s] > RANK[cur]) grants.set(g.p, g.s); }
    if (m.isSystem) grants.set("*:*", "all");
    return { userId, tenantId, tenantName: t?.name ?? "", membershipId: m.id, displayName: m.displayName, email: m.email, employeeId: m.employeeId, customerId: m.customerId, branchIds: m.branchIds, divisions: m.divisions, roles: [...new Set(gs.map((g) => g.role))], roleNames: [...new Set(gs.map((g) => g.roleName))], grants, isSystem: m.isSystem, depth: 0, ui: {} };
  });
}

export const getSession = cache(async () => auth().api.getSession({ headers: await headers() }));

/** Kontext der aktuellen Anfrage oder null. Der Mandant-Cookie ist nur eine Auswahl unter verifizierten Mitgliedschaften. */
export const getCtx = cache(async (): Promise<Ctx | null> => {
  const s = await getSession();
  if (!s) return null;
  const ms = (await rawDb().execute(sql`select tenant_id from app.memberships_of(${s.user.id})`)).rows as Array<{ tenant_id: string }>;
  const jar = await cookies();
  const wanted = jar.get(TENANT_COOKIE)?.value;
  const tenantId = ms.find((m) => m.tenant_id === wanted)?.tenant_id ?? ms[0]?.tenant_id;
  if (!tenantId) return null;
  const ctx = await loadCtx(s.user.id, tenantId);
  if (!ctx) return null;
  ctx.twoFactor = Boolean((s.user as { twoFactorEnabled?: boolean }).twoFactorEnabled);
  try { const f = JSON.parse(jar.get(FILTER_COOKIE)?.value ?? "{}") as Ctx["ui"]; ctx.ui = { branchId: typeof f.branchId === "string" ? f.branchId : undefined, division: typeof f.division === "string" ? f.division : undefined }; } catch { /* ungültiger Cookie = kein Filter */ }
  return ctx;
});
/** Für interne Seiten: leitet Anonyme zur Anmeldung und Kunden ins Portal. */
export async function requireCtx(p?: Permission): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) redirect("/anmelden");
  if (ctx.customerId) redirect("/portal");
  if (p && !can(ctx, p)) redirect("/kein-zugriff");
  return ctx;
}
export async function requirePortalCtx(): Promise<Ctx & { customerId: string }> {
  const ctx = await getCtx();
  if (!ctx) redirect("/anmelden");
  if (!ctx.customerId) redirect("/");
  return ctx as Ctx & { customerId: string };
}
export async function apiCtx(): Promise<Ctx> { const c = await getCtx(); if (!c) throw new AppError("Bitte melden Sie sich an.", 401, undefined, "nicht_angemeldet"); return c; }
