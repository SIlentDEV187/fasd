import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins";
import { drizzle } from "drizzle-orm/node-postgres";
import * as authSchema from "@/db/auth-schema";
import { pool } from "./db";
import { env } from "./env";
import { sendSystemMail } from "./mail";

function create() {
  return betterAuth({
    appName: "Betriebszentrale",
    secret: env("BETTER_AUTH_SECRET"), baseURL: env("BETTER_AUTH_URL"),
    database: drizzleAdapter(drizzle(pool("AUTH_DATABASE_URL"), { schema: authSchema }), { provider: "pg", schema: authSchema }),
    advanced: { database: { generateId: "uuid" }, useSecureCookies: env("BETTER_AUTH_URL").startsWith("https://") },
    emailAndPassword: {
      enabled: true, disableSignUp: true, minPasswordLength: 12, maxPasswordLength: 128, revokeSessionsOnPasswordReset: true, resetPasswordTokenExpiresIn: 3600,
      sendResetPassword: async ({ user, url }) => { await sendSystemMail({ to: user.email, subject: "Passwort zurücksetzen", text: `Guten Tag ${user.name},\n\nüber diesen Link vergeben Sie innerhalb einer Stunde ein neues Passwort:\n${url}\n\nWenn Sie das nicht angefordert haben, ignorieren Sie diese Nachricht.` }); },
    },
    // Kein Cookie-Cache: Sitzungswiderruf wirkt bei der nächsten Anfrage.
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24, cookieCache: { enabled: false } },
    rateLimit: { enabled: process.env.NODE_ENV === "production" && process.env.E2E !== "1", storage: "database", window: 60, max: 100, customRules: { "/sign-in/email": { window: 60, max: 5 }, "/request-password-reset": { window: 300, max: 3 }, "/two-factor/*": { window: 60, max: 5 } } },
    plugins: [twoFactor({ issuer: "Betriebszentrale" })],
  });
}
let instance: ReturnType<typeof create> | undefined;
export const auth = () => (instance ??= create());

/** Serverseitiges Anlegen eines Zugangs (Einladung, Demodaten). Öffentliche Registrierung ist gesperrt. */
export async function createLogin(input: { email: string; name: string; password: string }): Promise<string> {
  const c = await auth().$context;
  const existing = await c.internalAdapter.findUserByEmail(input.email.toLowerCase());
  if (existing) return existing.user.id;
  const u = await c.internalAdapter.createUser({ email: input.email.toLowerCase(), name: input.name, emailVerified: true }, { method: "admin" });
  await c.internalAdapter.linkAccount({ userId: u.id, providerId: "credential", accountId: u.id, password: await c.password.hash(input.password) });
  return u.id;
}
