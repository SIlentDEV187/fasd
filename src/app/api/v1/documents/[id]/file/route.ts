import { and, eq } from "drizzle-orm";
import { documents } from "@/db/schema";
import { notFound } from "@/lib/errors";
import { api } from "@/lib/server/api";
import { withTenant } from "@/lib/server/db";
import { documentAccess } from "@/modules/documents/access";
import { getObject } from "@/lib/server/storage";
const INLINE = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"]);
export const GET = api<{ id: string }>(async ({ req, ctx, params }) => {
  const d = await withTenant(ctx, async (tx) => { const [x] = await tx.select().from(documents).where(and(eq(documents.id, params.id), await documentAccess(tx, ctx))); return x; }); if (!d) throw notFound("Dokument");
  const data = await getObject(ctx.tenantId, d.storageKey); const inline = INLINE.has(d.mimeType) && !new URL(req.url).searchParams.has("download");
  return new Response(new Uint8Array(data), { headers: { "content-type": d.mimeType, "content-length": String(data.length), "content-disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(d.fileName)}`, "x-content-type-options": "nosniff", "cache-control": "private, no-store", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" } });
});
