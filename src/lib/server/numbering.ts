import "server-only";
import { sql } from "drizzle-orm";
import { todayISO } from "@/lib/format";
import { rows, type Tx } from "./db";
/** Fortlaufende Nummer je Mandant/Kreis/Jahr. Zeilensperre bis Transaktionsende ⇒ lückenlos auch bei Parallelität. */
export async function nextNumber(tx: Tx, key: string, prefix: string, day = todayISO()): Promise<string> {
  const year = Number(day.slice(0, 4));
  const [r] = await rows<{ prefix: string; next: number; padding: number }>(tx, sql`insert into number_ranges (key, prefix, year, next) values (${key}, ${prefix}, ${year}, 2) on conflict (tenant_id, key, year) do update set next = number_ranges.next + 1 returning prefix, next, padding`);
  return `${r!.prefix}-${year}-${String(r!.next - 1).padStart(r!.padding, "0")}`;
}
