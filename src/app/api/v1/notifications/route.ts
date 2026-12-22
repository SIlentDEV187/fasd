import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { notifications } from "@/db/schema";
import { api, body } from "@/lib/server/api";
import { parseInput, zId } from "@/lib/server/command";
import { withTenant } from "@/lib/server/db";
export const GET = api(({ ctx }) => withTenant(ctx, async (tx) => { const items = await tx.select({ id: notifications.id, title: notifications.title, body: notifications.body, href: notifications.href, severity: notifications.severity, readAt: notifications.readAt, createdAt: notifications.createdAt }).from(notifications).where(eq(notifications.userId, ctx.userId)).orderBy(desc(notifications.createdAt)).limit(30); const [u] = await tx.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, ctx.userId), isNull(notifications.readAt))); return { items, unread: u!.n }; }));
export const POST = api(async ({ req, ctx }) => { const i = parseInput(z.object({ ids: z.array(zId).optional() }), await body(req)); return withTenant(ctx, async (tx) => { await tx.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, ctx.userId), isNull(notifications.readAt), i.ids ? inArray(notifications.id, i.ids) : undefined)); return { ok: true }; }); });
