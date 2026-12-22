import { sql } from "drizzle-orm";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { assertSameOrigin, body, errorResponse } from "@/lib/server/api";
import { createLogin } from "@/lib/server/auth";
import { parseInput } from "@/lib/server/command";
import { sha256 } from "@/lib/server/crypto";
import { rawDb } from "@/lib/server/db";
/** Einladung annehmen (ohne Sitzung). Das 256-Bit-Token ist der einzige Nachweis; bestehende Passwörter werden nie geändert. */
export async function POST(req: Request) { try { assertSameOrigin(req); const i = parseInput(z.object({ token: z.string().min(20).max(200), password: z.string().min(12, "Mindestens 12 Zeichen").max(128) }), await body(req)); const h = sha256(i.token); const [inv] = (await rawDb().execute(sql`select * from app.invitation_by_token(${h})`)).rows as Array<{ email: string; display_name: string }>; if (!inv) throw new AppError("Die Einladung ist ungültig oder abgelaufen.", 410); const userId = await createLogin({ email: inv.email, name: inv.display_name, password: i.password }); await rawDb().execute(sql`select app.accept_invitation(${h}, ${userId}, ${inv.email})`); return Response.json({ ok: true }); } catch (e) { return errorResponse(e); } }
