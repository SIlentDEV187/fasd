import { AccountSecurity } from "@/components/account";
import { PageHeader } from "@/components/layout";
import { getSession, requireCtx } from "@/lib/server/context";
export const metadata = { title: "Konto & Sicherheit" };
export default async function Page() { const ctx = await requireCtx(); const s = await getSession(); return <><PageHeader title="Konto & Sicherheit" description={`${ctx.displayName}, ${ctx.email}. Rolle: ${ctx.roleNames.join(", ")}`} /><AccountSecurity twoFactor={Boolean(ctx.twoFactor)} current={s!.session.id} /></>; }
