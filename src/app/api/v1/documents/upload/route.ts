import { getTableName } from "drizzle-orm";
import { DOCUMENT_TYPES, documents } from "@/db/schema";
import { AppError, forbidden } from "@/lib/errors";
import { api } from "@/lib/server/api";
import { assertCan } from "@/lib/server/context";
import { withTenant } from "@/lib/server/db";
import { getRow, resourceOr404 } from "@/lib/server/resource-service";
import { MAX_UPLOAD, storeDocument } from "@/lib/server/storage";
import { eq } from "drizzle-orm";
export const POST = api(async ({ req, ctx }) => {
  if (ctx.customerId) throw forbidden(); assertCan(ctx, "documents:create"); if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD + 10_000) throw new AppError("Die Datei ist größer als 25 MB.", 413);
  const f = await req.formData(); const file = f.get("file"); if (!(file instanceof File)) throw new AppError("Bitte eine Datei auswählen."); const s = (k: string) => { const v = f.get(k); return typeof v === "string" && v ? v : null; }; const type = DOCUMENT_TYPES.find((t) => t === s("type")) ?? "sonstiges"; const resource = s("resource"), entityId = s("entityId"), op = s("operationId"), prev = s("previousVersionId");
  return withTenant({ ...ctx, context: "documents.upload" }, async (tx) => {
    if (op) { const [d] = await tx.select().from(documents).where(eq(documents.clientOperationId, op)); if (d) return { id: d.id, title: d.title }; }
    let entityType: string | null = null, customerId: string | null = null; if (resource && entityId) { const d = resourceOr404(resource); const row = await getRow(tx, ctx, d, entityId); entityType = getTableName(d.table); customerId = resource === "kunden" ? entityId : ((row.customerId as string) ?? null); }
    let version = 1; if (prev) { const [p] = await tx.select().from(documents).where(eq(documents.id, prev)).for("update"); if (!p || !p.isCurrent) throw new AppError("Die Vorgängerversion ist nicht mehr aktuell.", 409); if (p.locked) throw new AppError("Festgeschriebene Belege können nicht ersetzt werden.", 409); await getRow(tx, ctx, resourceOr404("dokumente"), prev, "edit"); version = p.version + 1; entityType = p.entityType; customerId = p.customerId; await tx.update(documents).set({ isCurrent: false }).where(eq(documents.id, p.id)); const d = await storeDocument(tx, ctx, { title: s("title") ?? p.title, type: p.type, fileName: file.name, data: Buffer.from(await file.arrayBuffer()), entityType, entityId: p.entityId, customerId, folder: p.folder, previousVersionId: p.id, version, confidential: p.confidential, portalVisible: p.portalVisible, clientOperationId: op }); return { id: d.id, title: d.title }; }
    const d = await storeDocument(tx, ctx, { title: s("title") ?? file.name, type, fileName: file.name, data: Buffer.from(await file.arrayBuffer()), entityType, entityId, customerId, folder: s("folder") ?? "/", confidential: entityType === "employees" || s("confidential") === "true", validUntil: s("validUntil"), clientOperationId: op }); return { id: d.id, title: d.title };
  });
}, { max: 60 });
