import "server-only";
import { AppError, translateError } from "@/lib/errors";
import { apiCtx, type Ctx } from "./context";
import { env } from "./env";

const buckets = new Map<string, { n: number; reset: number }>();
function limit(key: string, max: number) { const now = Date.now(); const b = buckets.get(key); if (!b || b.reset < now) { if (buckets.size > 10_000) buckets.clear(); buckets.set(key, { n: 1, reset: now + 60_000 }); return; } if (++b.n > max) throw new AppError("Zu viele Anfragen. Bitte warten Sie einen Moment.", 429, undefined, "limit"); }
/** CSRF: schreibende Anfragen nur von der eigenen Herkunft (zusätzlich zu SameSite=Lax). */
export function assertSameOrigin(req: Request) { const o = req.headers.get("origin"); const site = req.headers.get("sec-fetch-site"); if (o ? o !== new URL(env("BETTER_AUTH_URL")).origin && o !== new URL(req.url).origin : site && site !== "same-origin" && site !== "none") throw new AppError("Anfrage von fremder Herkunft abgelehnt.", 403); }
export function errorResponse(e: unknown): Response {
  const t = translateError(e);
  if (t instanceof AppError) return Response.json({ error: { message: t.message, code: t.code, fields: t.fields } }, { status: t.status });
  // Keine personenbezogenen Inhalte protokollieren: nur Typ, Code und Aufrufstelle
  const id = crypto.randomUUID().slice(0, 8); const x = t as { name?: string; code?: string; stack?: string }; console.error(JSON.stringify({ level: "error", id, name: x?.name, code: x?.code, at: x?.stack?.split("\n").slice(1, 5).map((s) => s.trim()) }));
  return Response.json({ error: { message: `Ein unerwarteter Fehler ist aufgetreten (Kennung ${id}).`, code: "intern" } }, { status: 500 });
}
type RC<P> = { params: Promise<P> };
export function api<P = Record<string, never>>(h: (a: { req: Request; ctx: Ctx; params: P }) => Promise<unknown>, o: { max?: number } = {}) {
  return async (req: Request, rc: RC<P>): Promise<Response> => { try { if (req.method !== "GET") assertSameOrigin(req); const ctx = await apiCtx(); limit(ctx.userId + (req.method === "GET" ? ":r" : ":w"), o.max ?? (req.method === "GET" ? 600 : 240)); const r = await h({ req, ctx, params: await rc.params }); return r instanceof Response ? r : Response.json(r ?? null, { headers: { "cache-control": "private, no-store" } }); } catch (e) { return errorResponse(e); } };
}
export async function body(req: Request): Promise<unknown> { if (!req.headers.get("content-type")?.startsWith("application/json")) throw new AppError("Content-Type application/json erforderlich.", 415); try { return await req.json(); } catch { throw new AppError("Ungültiges JSON."); } }
export function listParams(u: URL) { const s = u.searchParams; let filters: Record<string, unknown> = {}; try { filters = JSON.parse(s.get("filters") ?? "{}") as Record<string, unknown>; } catch { throw new AppError("Ungültiger Filter."); } return { q: s.get("q")?.slice(0, 200) || undefined, sort: s.get("sort") || undefined, dir: s.get("dir") === "desc" ? ("desc" as const) : ("asc" as const), page: Number(s.get("page")) || 1, pageSize: Number(s.get("pageSize")) || 25, filters, archived: s.get("archived") === "1", ids: s.get("ids")?.split(",").filter(Boolean) }; }
