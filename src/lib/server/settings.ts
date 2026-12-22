import "server-only";
import { eq } from "drizzle-orm";
import { systemSettings } from "@/db/schema";
import type { Tx } from "./db";
export interface CompanySettings { name: string; owner?: string; street: string; zip: string; city: string; country: string; phone: string; email: string; web?: string; taxNumber: string; vatId: string; iban: string; bic: string; bankName: string; register?: string; court?: string; contactName: string; isDemo?: boolean }
export interface CalcSettings { hourlyCost: number; targetMargin: number; minimumMargin: number; performanceRates: Record<string, number>; floorSurchargePercent: number; walkSurchargePercent: number; riskPercent: number; laundryPricePerKg: number; laundryMinimum: number; laundryExpressPercent: number; laundryPickupFee: number; laundryDeliveryFee: number; overheadPercent: number }
export interface DunningSettings { graceDays: number[]; fees: number[]; newDueDays: number }
export interface Branding { primary: string; accent: string; logoDocumentId?: string }
export const DEFAULTS = {
  calc: { hourlyCost: 24, targetMargin: 20, minimumMargin: 8, performanceRates: { buero: 200, sanitaer: 60, treppenhaus: 150, glas: 40, grundreinigung: 25, flur: 300, praxis: 140 }, floorSurchargePercent: 5, walkSurchargePercent: 1, riskPercent: 5, laundryPricePerKg: 2.4, laundryMinimum: 15, laundryExpressPercent: 30, laundryPickupFee: 8, laundryDeliveryFee: 12, overheadPercent: 0 } as CalcSettings,
  dunning: { graceDays: [7, 14, 14, 14], fees: [0, 5, 10, 0], newDueDays: 7 } as DunningSettings,
  branding: { primary: "#10243f", accent: "#0b6e7f" } as Branding,
  company: null as CompanySettings | null,
};
export async function getSetting<K extends keyof typeof DEFAULTS>(tx: Tx, key: K): Promise<(typeof DEFAULTS)[K]> {
  const [r] = await tx.select({ v: systemSettings.value }).from(systemSettings).where(eq(systemSettings.key, key));
  const d = DEFAULTS[key]; return (r ? (d && typeof d === "object" ? { ...d, ...(r.v as object) } : r.v) : d) as (typeof DEFAULTS)[K];
}
export async function putSetting(tx: Tx, key: string, value: unknown) { await tx.insert(systemSettings).values({ key, value }).onConflictDoUpdate({ target: [systemSettings.tenantId, systemSettings.key], set: { value } }); }
