import { api } from "@/lib/server/api";
import { history } from "@/lib/server/resource-service";
export const GET = api<{ resource: string; id: string }>(({ ctx, params }) => history(ctx, params.resource, params.id));
