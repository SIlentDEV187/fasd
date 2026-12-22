import "server-only";
import nodemailer from "nodemailer";
import { optEnv } from "./env";
export type Mail = { to: string; subject: string; text: string; attachments?: Array<{ filename: string; content: Buffer; contentType?: string }> };
export const mailConfigured = () => Boolean(optEnv("SMTP_URL") && optEnv("MAIL_FROM"));
/** Versendet nur mit konfiguriertem SMTP. Andernfalls ausdrücklich "simuliert" – es wird nichts vorgetäuscht. */
export async function sendMail(m: Mail): Promise<"gesendet" | "simuliert"> {
  if (!mailConfigured()) return "simuliert";
  await nodemailer.createTransport(optEnv("SMTP_URL")!).sendMail({ from: optEnv("MAIL_FROM"), ...m });
  return "gesendet";
}
export async function sendSystemMail(m: Mail) {
  const r = await sendMail(m);
  if (r === "simuliert" && process.env.NODE_ENV !== "production") console.info(`[Testbetrieb, nicht versendet] An: ${m.to}\nBetreff: ${m.subject}\n${m.text}`);
  if (r === "simuliert" && process.env.NODE_ENV === "production") console.warn("System-E-Mail nicht versendet: SMTP_URL/MAIL_FROM nicht konfiguriert");
}
