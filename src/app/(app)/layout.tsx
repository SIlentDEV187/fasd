import { asc, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { Shell } from "@/components/shell";
import { branches, DIVISIONS } from "@/db/schema";
import { label } from "@/lib/labels";
import { NAV, QUICK_ACTIONS } from "@/lib/nav";
import { can, requireCtx } from "@/lib/server/context";
import { withTenant } from "@/lib/server/db";
import { getSetting } from "@/lib/server/settings";
const HEX = /^#[0-9a-f]{6}$/i;
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx(); const jar = await cookies(); const { b, brand } = await withTenant(ctx, async (tx) => ({ b: await tx.select({ id: branches.id, name: branches.name }).from(branches).where(isNull(branches.archivedAt)).orderBy(asc(branches.name)), brand: await getSetting(tx, "branding") }));
  const divs = DIVISIONS.filter((d) => !ctx.divisions.length || ctx.divisions.includes(d)); const nav = NAV.map((g) => ({ ...g, items: g.items.filter((i) => (!i.permission || can(ctx, i.permission)) && (!i.division || divs.includes(i.division as never))) })).filter((g) => g.items.length); const dark = jar.get("bz_design")?.value === "dark";
  const css = !dark && HEX.test(brand.primary) && HEX.test(brand.accent) ? `html:not(.dark){--brand:${brand.primary};--accent:${brand.accent}}` : null;
  return <>{css && <style>{css}</style>}<Shell nav={nav} quick={QUICK_ACTIONS.filter((q) => can(ctx, q.permission!))} user={{ name: ctx.displayName, roles: ctx.roleNames.join(", "), tenant: ctx.tenantName }} branches={b.filter((x) => !ctx.branchIds.length || ctx.branchIds.includes(x.id))} divisions={divs.map((d) => ({ value: d, label: label(d) }))} ui={ctx.ui} theme={dark ? "dark" : "light"} collapsed={jar.get("bz_leiste")?.value === "schmal"}>{children}</Shell></>;
}
