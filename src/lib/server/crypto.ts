import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "./env";
const key = () => { const k = Buffer.from(env("FIELD_ENCRYPTION_KEY"), "hex"); if (k.length !== 32) throw new Error("FIELD_ENCRYPTION_KEY muss 32 Byte (64 Hex-Zeichen) lang sein"); return k; };
/** AES-256-GCM; Format v1.<iv>.<tag>.<daten> (base64url). */
export function encryptField(plain: string): string { const iv = randomBytes(12); const c = createCipheriv("aes-256-gcm", key(), iv); const d = Buffer.concat([c.update(plain, "utf8"), c.final()]); return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), d.toString("base64url")].join("."); }
export function decryptField(enc: string): string { const [v, iv, tag, data] = enc.split("."); if (v !== "v1" || !iv || !tag || data === undefined) throw new Error("Unbekanntes Verschlüsselungsformat"); const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url")); d.setAuthTag(Buffer.from(tag, "base64url")); return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8"); }
export const sha256 = (v: string | Buffer) => createHash("sha256").update(v).digest("hex");
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");
/** Nicht sprechende Kennung für QR-Codes (keine Kundendaten, ohne verwechselbare Zeichen). */
export function publicCode(prefix: string) { const a = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; return prefix + "-" + [...randomBytes(12)].map((b) => a[b % 32]).join(""); }
