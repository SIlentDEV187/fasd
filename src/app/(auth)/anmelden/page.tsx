import type { SP } from "@/lib/server/page";
import { LoginForm } from "@/components/auth-forms";
import { getCtx } from "@/lib/server/context";
import { redirect } from "next/navigation";
import { DEMO_LOGINS } from "@/lib/demo";
export const metadata = { title: "Anmelden" };
export default async function Page({ searchParams }: { searchParams: SP }) { if (await getCtx()) redirect("/"); const w = (await searchParams).weiter; const next = typeof w === "string" && /^\/[^/\\]/.test(w) ? w : "/"; return <LoginForm next={next} demo={process.env.DEMO_MODE === "1" ? DEMO_LOGINS : undefined} />; }
