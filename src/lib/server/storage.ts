import "server-only";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { documents } from "@/db/schema";
import { AppError } from "@/lib/errors";
import type { Ctx } from "./context";
import { sha256 } from "./crypto";
import type { Tx } from "./db";
import { env, optEnv } from "./env";

/** Privater Speicher. Schlüssel beginnen immer mit der Mandanten-ID; Auslieferung nur über die berechtigte API. */
let s3: S3Client | undefined;
const client = () => (s3 ??= new S3Client({ endpoint: optEnv("S3_ENDPOINT"), region: optEnv("S3_REGION") ?? "eu-central-1", forcePathStyle: true, credentials: { accessKeyId: env("S3_ACCESS_KEY_ID"), secretAccessKey: env("S3_SECRET_ACCESS_KEY") } }));
const isS3 = () => optEnv("STORAGE_DRIVER") === "s3";
const local = (key: string) => { const root = path.resolve(/*turbopackIgnore: true*/ env("STORAGE_PATH")); const p = path.resolve(root, key); if (!p.startsWith(root + path.sep)) throw new Error("Ungültiger Speicherpfad"); return p; };
export async function putObject(key: string, data: Buffer, mime: string) { if (isS3()) { await client().send(new PutObjectCommand({ Bucket: env("S3_BUCKET"), Key: key, Body: data, ContentType: mime, ServerSideEncryption: optEnv("S3_SSE") as "AES256" | undefined })); return; } const p = local(key); await mkdir(path.dirname(p), { recursive: true }); await writeFile(p, data, { flag: "wx" }); }
export async function getObject(tenantId: string, key: string): Promise<Buffer> { if (!key.startsWith(`${tenantId}/`)) throw new Error("Speicherschlüssel gehört nicht zum Mandanten"); if (isS3()) { const r = await client().send(new GetObjectCommand({ Bucket: env("S3_BUCKET"), Key: key })); return Buffer.from(await r.Body!.transformToByteArray()); } return readFile(local(key)); }

/** Dateityp anhand der Signatur, nicht anhand von Name oder Angabe des Browsers. */
export function sniff(b: Buffer, name: string): string | null {
  const h = b.subarray(0, 12); const hex = h.toString("hex"); const ext = path.extname(name).toLowerCase();
  if (hex.startsWith("25504446")) return "application/pdf"; if (hex.startsWith("ffd8ff")) return "image/jpeg"; if (hex.startsWith("89504e470d0a1a0a")) return "image/png"; if (h.toString("latin1", 0, 4) === "RIFF" && h.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (h.toString("latin1", 4, 8) === "ftyp") return /heic|heix|mif1/.test(h.toString("latin1", 8, 12)) ? "image/heic" : "video/mp4"; if (hex.startsWith("1a45dfa3")) return "video/webm";
  if (hex.startsWith("504b0304")) return { ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }[ext] ?? null;
  if ([".csv", ".txt"].includes(ext) && !b.includes(0)) return "text/plain"; if (ext === ".xml" && /^\uFEFF?\s*</.test(b.toString("utf8", 0, 20))) return "application/xml"; return null;
}
export const MAX_UPLOAD = 25 * 1024 * 1024;
export interface StoreInput { title: string; type: typeof documents.$inferInsert.type; fileName: string; data: Buffer; mimeType?: string; entityType?: string | null; entityId?: string | null; customerId?: string | null; folder?: string; confidential?: boolean; portalVisible?: boolean; validUntil?: string | null; locked?: boolean; retentionYears?: number; previousVersionId?: string | null; version?: number; clientOperationId?: string | null }
export async function storeDocument(tx: Tx, ctx: Pick<Ctx, "tenantId">, i: StoreInput) {
  if (!i.data.length) throw new AppError("Die Datei ist leer."); if (i.data.length > MAX_UPLOAD) throw new AppError("Die Datei ist größer als 25 MB.", 413);
  const mime = i.mimeType ?? sniff(i.data, i.fileName); if (!mime) throw new AppError("Dieser Dateityp ist nicht zugelassen. Erlaubt sind PDF, Bilder, MP4/WebM, DOCX, XLSX, CSV, TXT und XML.", 415);
  const fileName = path.basename(i.fileName).replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 150) || "datei"; const key = `${ctx.tenantId}/${new Date().getUTCFullYear()}/${randomUUID()}`;
  await putObject(key, i.data, mime); const y = i.retentionYears ? new Date().getUTCFullYear() + i.retentionYears : null;
  const [d] = await tx.insert(documents).values({ title: i.title, type: i.type, fileName, mimeType: mime, sizeBytes: i.data.length, sha256: sha256(i.data), storageKey: key, entityType: i.entityType, entityId: i.entityId, customerId: i.customerId, folder: i.folder ?? "/", confidential: i.confidential ?? false, portalVisible: i.portalVisible ?? false, validUntil: i.validUntil, locked: i.locked ?? false, retentionUntil: y ? `${y}-12-31` : null, previousVersionId: i.previousVersionId, version: i.version ?? 1, clientOperationId: i.clientOperationId }).returning(); return d!;
}
