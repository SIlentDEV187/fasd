import type { SP } from "@/lib/server/page";
import { ForgotForm, PasswordForm } from "@/components/auth-forms";
export const metadata = { title: "Neues Passwort", referrer: "no-referrer" };
export default async function Page({ searchParams }: { searchParams: SP }) { const { token } = await searchParams; return typeof token === "string" ? <PasswordForm token={token} /> : <ForgotForm />; }
