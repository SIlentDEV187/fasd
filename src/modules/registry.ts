import "server-only";
import type { Command } from "@/lib/server/command";
import type { ResourceDef } from "@/lib/server/resource";
import type { ModuleDef } from "./types";
import { assistantModule } from "./assistant";
import { automationModule } from "./automation";
import { cleaningModule } from "./cleaning";
import { clearanceModule } from "./clearance";
import { communicationModule } from "./communication";
import { crmModule } from "./crm";
import { documentsModule } from "./documents";
import { financeModule } from "./finance";
import { fleetModule } from "./fleet";
import { laundryModule } from "./laundry";
import { objectsModule } from "./objects";
import { ordersModule } from "./orders";
import { planningModule } from "./planning";
import { portalModule } from "./portal";
import { salesModule } from "./sales";
import { settingsModule } from "./settings";
import { staffModule } from "./staff";

/** Lazy, weil Module sich gegenseitig referenzieren dürfen. */
let cache: { resources: Map<string, ResourceDef>; commands: Map<string, Command>; modules: ModuleDef[] } | undefined;
function registry() {
  if (cache) return cache;
  const modules: ModuleDef[] = [crmModule, objectsModule, salesModule, ordersModule, planningModule, staffModule, fleetModule, cleaningModule, laundryModule, clearanceModule, financeModule, documentsModule, communicationModule, automationModule, portalModule, settingsModule, assistantModule];
  const resources = new Map<string, ResourceDef>(); const commands = new Map<string, Command>();
  for (const m of modules) {
    for (const r of m.resources ?? []) { if (resources.has(r.slug)) throw new Error(`Ressource doppelt: ${r.slug}`); resources.set(r.slug, r); }
    for (const c of m.commands ?? []) { if (commands.has(c.name)) throw new Error(`Befehl doppelt: ${c.name}`); commands.set(c.name, c as Command); }
  }
  return (cache = { resources, commands, modules });
}
export const getResource = (slug: string) => registry().resources.get(slug);
export const allResources = () => [...registry().resources.values()];
export const getCommand = (name: string) => registry().commands.get(name);
export const allCommands = () => [...registry().commands.values()];
export const orderGuards = () => registry().modules.flatMap((m) => m.orderGuards ?? []);
export const dailyJobs = () => registry().modules.flatMap((m) => m.dailyJobs ?? []);
export const eventHandlers = () => registry().modules.flatMap((m) => m.eventHandlers ?? []);
