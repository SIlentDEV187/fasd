import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { savedViews } from "@/db/schema";
import { api, body } from "@/lib/server/api";
import { parseInput } from "@/lib/server/command";
import { withTenant } from "@/lib/server/db";
export const GET = api(({ req, ctx }) => withTenant(ctx, (tx) => tx.select({ id: savedViews.id, name: savedViews.name, state: savedViews.state }).from(savedViews).where(and(eq(savedViews.userId, ctx.userId), eq(savedViews.resource, new URL(req.url).searchParams.get("resource") ?? ""))).orderBy(asc(savedViews.name))));
export const POST = api(async ({ req, ctx }) => { const i = parseInput(z.object({ resource: z.string().max(60), name: z.string().trim().min(1, "Bitte einen Namen angeben").max(60), state: z.record(z.string(), z.unknown()) }), await body(req)); return withTenant(ctx, async (tx) => { const [v] = await tx.insert(savedViews).values({ ...i, userId: ctx.userId }).onConflictDoUpdate({ target: [savedViews.tenantId, savedViews.userId, savedViews.resource, savedViews.name], set: { state: i.state } }).returning({ id: savedViews.id }); return v; }); });
export const DELETE = api(({ req, ctx }) => withTenant(ctx, async (tx) => { await tx.delete(savedViews).where(and(eq(savedViews.userId, ctx.userId), eq(savedViews.id, new URL(req.url).searchParams.get("id") ?? "00000000-0000-0000-0000-000000000000"))); return { ok: true }; }));
