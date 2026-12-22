import Decimal from "decimal.js";
Decimal.set({ precision: 30, rounding: Decimal.ROUND_HALF_UP });
export type Num = Decimal.Value | null | undefined;
export const D = (v: Num) => new Decimal(v ?? 0);
/** Kaufmännisch auf 2 Stellen gerundeter Datenbankwert. */
export const eur = (v: Num) => D(v).toFixed(2);
export const q3 = (v: Num) => D(v).toFixed(3);

export type LineInput = { quantity: Num; unitPrice: Num; discountPercent?: Num; taxRate?: Num };
export const lineNet = (l: LineInput) => D(l.quantity).mul(D(l.unitPrice)).mul(D(1).minus(D(l.discountPercent).div(100))).toDecimalPlaces(2);

export type TaxGroup = { rate: string; net: string; tax: string };
/** Summen je Steuersatz; die Steuer wird je Satz auf die Nettosumme gerechnet (EN 16931, BR-CO-17). */
export function totals(lines: Array<{ net: Num; taxRate: Num }>, opts: { discountPercent?: Num; reverseCharge?: boolean } = {}) {
  const groups = new Map<string, Decimal>();
  for (const l of lines) { const r = (opts.reverseCharge ? D(0) : D(l.taxRate)).toFixed(2); groups.set(r, (groups.get(r) ?? D(0)).plus(D(l.net))); }
  const f = D(1).minus(D(opts.discountPercent).div(100));
  const taxes: TaxGroup[] = [...groups].map(([rate, n]) => { const net = n.mul(f).toDecimalPlaces(2); return { rate, net: net.toFixed(2), tax: net.mul(rate).div(100).toFixed(2) }; });
  const net = taxes.reduce((s, t) => s.plus(t.net), D(0)); const tax = taxes.reduce((s, t) => s.plus(t.tax), D(0));
  return { net: net.toFixed(2), tax: tax.toFixed(2), gross: net.plus(tax).toFixed(2), taxes };
}
