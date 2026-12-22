import { sql } from "drizzle-orm";
import { rawDb } from "@/lib/server/db";
export const dynamic = "force-dynamic";
export async function GET() { try { await rawDb().execute(sql`select 1`); return Response.json({ status: "ok" }); } catch { return Response.json({ status: "fehler" }, { status: 503 }); } }
