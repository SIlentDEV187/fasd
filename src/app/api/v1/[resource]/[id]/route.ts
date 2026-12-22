import { api, body } from "@/lib/server/api";
import { getDetail, save, setArchived } from "@/lib/server/resource-service";
type P = { resource: string; id: string };
export const GET = api<P>(async ({ ctx, params }) => (await getDetail(ctx, params.resource, params.id)).list);
export const PATCH = api<P>(async ({ req, ctx, params }) => ({ id: (await save(ctx, params.resource, await body(req), params.id)).id }));
export const DELETE = api<P>(({ ctx, params }) => setArchived(ctx, params.resource, [params.id], true));
