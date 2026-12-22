import { api } from "@/lib/server/api";
import { withTenant } from "@/lib/server/db";
import { getRow, resourceOr404 } from "@/lib/server/resource-service";
import { quotePdfBuffer } from "@/modules/sales/pdf";
export const GET = api<{ id: string }>(({ ctx, params }) => withTenant(ctx, async (tx) => { await getRow(tx, ctx, resourceOr404("angebote"), params.id); const r = await quotePdfBuffer(tx, params.id); return new Response(new Uint8Array(r.buffer), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="Vorschau-${r.quote.number}.pdf"`, "cache-control": "private, no-store" } }); }));
