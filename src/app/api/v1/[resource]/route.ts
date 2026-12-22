import { api, body, listParams } from "@/lib/server/api";
import { list, save } from "@/lib/server/resource-service";
type P = { resource: string };
export const GET = api<P>(({ req, ctx, params }) => list(ctx, params.resource, listParams(new URL(req.url))));
export const POST = api<P>(async ({ req, ctx, params }) => { const r = await save(ctx, params.resource, await body(req)); return Response.json({ id: r.id }, { status: 201 }); });
