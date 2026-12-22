import { z } from "zod";
import { api, body } from "@/lib/server/api";
import { parseInput, zId } from "@/lib/server/command";
import { setArchived } from "@/lib/server/resource-service";
export const POST = api<{ resource: string }>(async ({ req, ctx, params }) => { const i = parseInput(z.object({ ids: z.array(zId).min(1).max(200), archived: z.boolean().default(true) }), await body(req)); return setArchived(ctx, params.resource, i.ids, i.archived); });
