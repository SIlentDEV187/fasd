import { sql } from "drizzle-orm";
import { PasswordForm } from "@/components/auth-forms";
import { sha256 } from "@/lib/server/crypto";
import { rawDb } from "@/lib/server/db";
export const metadata = { title: "Einladung", referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) { const { token } = await params; const [i] = (await rawDb().execute(sql`select * from app.invitation_by_token(${sha256(token)})`)).rows as Array<{ email: string; display_name: string; tenant_name: string }>; return i ? <PasswordForm token={token} invite={{ email: i.email, name: i.display_name, tenant: i.tenant_name }} /> : <div><h1 className="text-2xl font-semibold">Einladung nicht mehr gültig</h1><p className="mt-2 text-muted">Bitten Sie Ihre Administration um eine neue Einladung.</p></div>; }
