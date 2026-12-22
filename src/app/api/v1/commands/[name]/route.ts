import { AppError } from "@/lib/errors";
import { api, body } from "@/lib/server/api";
import { executeCommand } from "@/lib/server/command";
import { getCommand } from "@/modules/registry";
export const POST = api<{ name: string }>(async ({ req, ctx, params }) => { const c = getCommand(params.name); if (!c) throw new AppError("Unbekannter Befehl.", 404); const key = req.headers.get("idempotency-key") ?? undefined; if (key && key.length > 100) throw new AppError("Idempotenzschlüssel zu lang."); return executeCommand(c, ctx, await body(req), { idempotencyKey: key }); });
