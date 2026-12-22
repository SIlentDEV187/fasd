import { z } from "zod";
import { cookies } from "next/headers";
import { DIVISIONS } from "@/db/schema";
import { api, body } from "@/lib/server/api";
import { parseInput, zId } from "@/lib/server/command";
import { FILTER_COOKIE } from "@/lib/server/context";
/** Standort-/Bereichsauswahl: reiner Anzeigefilter, erweitert niemals Rechte. */
export const POST = api(async ({ req }) => { const i = parseInput(z.object({ branchId: zId.nullish(), division: z.enum(DIVISIONS).nullish() }), await body(req)); (await cookies()).set(FILTER_COOKIE, JSON.stringify({ branchId: i.branchId ?? undefined, division: i.division ?? undefined }), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 }); return { ok: true }; });
