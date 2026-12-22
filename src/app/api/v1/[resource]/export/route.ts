import { api, listParams } from "@/lib/server/api";
import { exportCsv } from "@/lib/server/resource-service";
export const GET = api<{ resource: string }>(async ({ req, ctx, params }) => new Response(await exportCsv(ctx, params.resource, listParams(new URL(req.url))), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${params.resource.replace(/[^a-z-]/g, "")}-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "private, no-store" } }), { max: 60 });
