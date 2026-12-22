import type { Command } from "@/lib/server/command";
import type { Ctx } from "@/lib/server/context";
import type { Tx } from "@/lib/server/db";
import type { ResourceDef } from "@/lib/server/resource";
import type { orders } from "@/db/schema";
export type OrderRow = typeof orders.$inferSelect;
/** Prüfung vor Abnahme/Abschluss eines Auftrags; liefert Hinderungsgründe. */
export type OrderGuard = (a: { tx: Tx; ctx: Ctx; order: OrderRow; target: "abgenommen" | "abgeschlossen" }) => Promise<string[]>;
/** Täglicher Hintergrundlauf je Mandant; muss idempotent sein. */
export type DailyJob = { name: string; run: (a: { tx: Tx; ctx: Ctx; day: string }) => Promise<unknown> };
/** Reaktion auf Fachereignisse außerhalb konfigurierbarer Regeln (fest verdrahtete Prozesslogik). */
export type EventHandler = { type: string; run: (a: { tx: Tx; ctx: Ctx; event: { id: string; type: string; entityType: string; entityId: string; payload: Record<string, unknown> } }) => Promise<unknown> };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface ModuleDef { resources?: ResourceDef[]; commands?: Command<any, any>[]; orderGuards?: OrderGuard[]; dailyJobs?: DailyJob[]; eventHandlers?: EventHandler[] }
