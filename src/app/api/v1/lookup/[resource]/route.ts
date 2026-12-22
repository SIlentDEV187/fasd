import { api } from "@/lib/server/api";
import { lookup } from "@/lib/server/resource-service";
export const GET = api<{ resource: string }>(({ req, ctx, params }) => { const s = new URL(req.url).searchParams; return lookup(ctx, params.resource, (s.get("q") ?? "").slice(0, 100), s.get("ids")?.split(",").filter(Boolean)); });
