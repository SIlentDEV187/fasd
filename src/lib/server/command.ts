import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { idempotencyKeys } from "@/db/schema";
import { AppError, forbidden, translateError } from "@/lib/errors";
import type { Permission, Scope } from "@/lib/permissions";
import { assertCan, type Ctx } from "./context";
import { sha256 } from "./crypto";
import { withTenant, type Tx } from "./db";

export interface CommandArgs<I> { ctx: Ctx; tx: Tx; input: I; scope: Scope }
export interface Command<I = unknown, O = unknown> {
  name: string; title: string; /** null nur mit eigener Prüfung in run() */ permission: Permission | null; audience?: "intern" | "portal"; input: z.ZodType<I>; run: (a: CommandArgs<I>) => Promise<O>;
}
/** Jede fachliche Zustandsänderung ist ein Befehl: UI, REST-API, Offline-Sync, Automatisierung und Tests nutzen denselben Weg. */
export function defineCommand<S extends z.ZodType, O>(c: { name: string; title: string; permission: Permission | null; audience?: "intern" | "portal"; input: S; run: (a: CommandArgs<z.output<S>>) => Promise<O> }): Command<z.output<S>, O> { return c as unknown as Command<z.output<S>, O>; }

export function parseInput<T>(schema: z.ZodType<T>, raw: unknown): T {
  const r = schema.safeParse(raw ?? {});
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const i of r.error.issues) fields[i.path.join(".") || "_"] ??= i.message;
  throw new AppError("Bitte prüfen Sie die Eingaben.", 422, fields, "eingabe");
}

export async function executeCommand<I, O>(cmd: Command<I, O>, ctx: Ctx, raw: unknown, opts: { idempotencyKey?: string } = {}): Promise<O> {
  if (cmd.audience === "portal" ? !ctx.customerId : Boolean(ctx.customerId)) throw forbidden();
  const scope: Scope = cmd.permission ? assertCan(ctx, cmd.permission) : "own";
  const input = parseInput(cmd.input, raw);
  try {
    return await withTenant({ ...ctx, context: cmd.name }, async (tx) => {
      const key = opts.idempotencyKey;
      if (key) {
        const requestHash = sha256(JSON.stringify(raw ?? {}));
        const ins = await tx.insert(idempotencyKeys).values({ userId: ctx.userId, key, command: cmd.name, requestHash }).onConflictDoNothing().returning({ id: idempotencyKeys.id });
        if (!ins.length) {
          const [old] = await tx.select().from(idempotencyKeys).where(and(eq(idempotencyKeys.userId, ctx.userId), eq(idempotencyKeys.key, key)));
          if (!old || old.command !== cmd.name || old.requestHash !== requestHash) throw new AppError("Der Idempotenzschlüssel wurde bereits für eine andere Anfrage verwendet.", 409);
          return old.response as O;
        }
      }
      const result = await cmd.run({ ctx, tx, input, scope });
      if (key) await tx.update(idempotencyKeys).set({ response: result ?? null }).where(and(eq(idempotencyKeys.userId, ctx.userId), eq(idempotencyKeys.key, key)));
      return result;
    });
  } catch (e) { throw translateError(e); }
}
// Wiederverwendbare Eingabetypen
export const zId = z.uuid("Bitte auswählen");
export const zMoney = z.coerce.number("Bitte einen Betrag angeben").min(0, "Darf nicht negativ sein").max(99_999_999);
export const zQty = z.coerce.number("Bitte eine Zahl angeben").min(0, "Darf nicht negativ sein");
export const zDay = z.iso.date("Bitte ein gültiges Datum angeben");
export const zTs = z.coerce.date("Bitte einen gültigen Zeitpunkt angeben");
export const zText = (max = 5000) => z.string().trim().min(1, "Pflichtangabe").max(max);
export const zOptText = (max = 5000) => z.string().trim().max(max).nullish().transform((v) => v || null);
