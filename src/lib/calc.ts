import { D, eur, q3, type Num } from "./money";
/** Reine Kalkulationsfunktionen (ohne Datenbank). Prozentwerte als 0–100. */
const price = (cost: ReturnType<typeof D>, margin: Num) => { const m = D(margin); if (m.gte(100) || m.lt(0)) throw new Error("Zielmarge muss zwischen 0 und unter 100 % liegen"); return cost.div(D(1).minus(m.div(100))); };
const finish = (cost: ReturnType<typeof D>, margin: Num) => { const p = price(cost, margin); return { totalCost: eur(cost), price: eur(p), contribution: D(eur(p)).minus(eur(cost)).toFixed(2), margin: p.isZero() ? "0.00" : p.minus(cost).div(p).mul(100).toFixed(2) }; };

export interface CleaningCalcInput { area: Num; performanceRate: Num; setupHours?: Num; extraHours?: Num; hourlyCost: Num; material?: Num; travel?: Num; machines?: Num; overhead?: Num; targetMargin: Num; visitsPerMonth?: Num }
export function calcCleaning(i: CleaningCalcInput) {
  if (D(i.performanceRate).lte(0)) throw new Error("Leistungswert muss größer als 0 sein");
  const cleaning = D(i.area).div(D(i.performanceRate)); const hours = cleaning.plus(D(i.setupHours)).plus(D(i.extraHours)); const personnel = hours.mul(D(i.hourlyCost));
  const cost = personnel.plus(D(i.material)).plus(D(i.travel)).plus(D(i.machines)).plus(D(i.overhead)); const f = finish(cost, i.targetMargin); const v = D(i.visitsPerMonth ?? 1);
  return { cleaningHours: q3(cleaning), personHours: q3(hours), personnelCost: eur(personnel), ...f, monthlyPrice: D(f.price).mul(v).toFixed(2), monthlyCost: D(f.totalCost).mul(v).toFixed(2), monthlyHours: q3(hours.mul(v)) };
}

export interface LaundryCalcInput { mode: "kg" | "stueck" | "pauschal"; grossKg?: Num; tareKg?: Num; pricePerKg?: Num; items?: Array<{ quantity: Num; unitPrice: Num }>; flatPrice?: Num; discountPercent?: Num; minimumOrderValue?: Num; expressPercent?: Num; pickupFee?: Num; deliveryFee?: Num }
export function calcLaundry(i: LaundryCalcInput) {
  const netKg = D(i.grossKg).minus(D(i.tareKg)); if (netKg.lt(0)) throw new Error("Tara darf nicht größer als das Bruttogewicht sein");
  const pieces = (i.items ?? []).reduce((s, x) => s.plus(D(x.quantity).mul(D(x.unitPrice)).toDecimalPlaces(2)), D(0));
  let goods = i.mode === "kg" ? netKg.mul(D(i.pricePerKg)).plus(pieces) : i.mode === "pauschal" ? D(i.flatPrice) : pieces;
  goods = goods.mul(D(1).minus(D(i.discountPercent).div(100))).toDecimalPlaces(2);
  const minimumApplied = goods.lt(D(i.minimumOrderValue)); if (minimumApplied) goods = D(i.minimumOrderValue);
  const express = goods.mul(D(i.expressPercent)).div(100).toDecimalPlaces(2);
  return { netKg: q3(netKg), itemsNet: eur(goods), express: eur(express), minimumApplied, totalNet: eur(goods.plus(express).plus(D(i.pickupFee)).plus(D(i.deliveryFee))) };
}

export interface ClearanceCalcInput { staff: Num; hoursPerPerson: Num; hourlyCost: Num; travelHours?: Num; vehicleCost?: Num; fuel?: Num; containers?: Num; disposalTons?: Num; disposalPricePerTon?: Num; disposalFees?: Num; dismantling?: Num; external?: Num; protection?: Num; other?: Num; floors?: Num; elevator?: boolean; walkMeters?: Num; floorSurchargePercent?: Num; walkSurchargePercent?: Num; riskPercent?: Num; creditValue?: Num; targetMargin: Num; minimumMargin?: Num; volume?: Num; weightKg?: Num; vehicleVolume?: Num; vehiclePayloadKg?: Num; vehicles?: Num }
export function calcClearance(i: ClearanceCalcInput) {
  const extraFloors = i.elevator ? D(0) : D(i.floors); const effort = D(1).plus(extraFloors.mul(D(i.floorSurchargePercent)).div(100)).plus(D(i.walkMeters).div(10).floor().mul(D(i.walkSurchargePercent)).div(100));
  const perPerson = D(i.hoursPerPerson).mul(effort); const hours = perPerson.plus(D(i.travelHours)).mul(D(i.staff)); const personnel = hours.mul(D(i.hourlyCost)); const disposal = D(i.disposalTons).mul(D(i.disposalPricePerTon)).plus(D(i.disposalFees));
  const base = [i.vehicleCost, i.fuel, i.containers, i.dismantling, i.external, i.protection, i.other].reduce<ReturnType<typeof D>>((s, x) => s.plus(D(x)), personnel.plus(disposal)); const risk = base.mul(D(i.riskPercent)).div(100); const cost = base.plus(risk);
  // Nutzlast und Ladevolumen getrennt: maßgeblich ist der größere Bedarf
  const byVolume = i.vehicleVolume && D(i.vehicleVolume).gt(0) ? D(i.volume).div(D(i.vehicleVolume)).ceil() : D(0); const byWeight = i.vehiclePayloadKg && D(i.vehiclePayloadKg).gt(0) ? D(i.weightKg ?? D(i.disposalTons).mul(1000)).div(D(i.vehiclePayloadKg)).ceil() : D(0);
  const trips = (byVolume.gt(byWeight) ? byVolume : byWeight).toNumber(); const f = finish(cost, i.targetMargin); const credit = D(i.creditValue);
  return { personHours: q3(hours), personnelCost: eur(personnel), disposalCost: eur(disposal), riskReserve: eur(risk), ...f, minimumPrice: eur(price(cost, i.minimumMargin ?? 0)), customerPrice: D(f.price).minus(credit).toFixed(2), creditValue: eur(credit), durationHours: q3(perPerson.plus(D(i.travelHours))), trips, tripsByVolume: byVolume.toNumber(), tripsByWeight: byWeight.toNumber(), vehiclesNeeded: trips ? Math.max(1, D(i.vehicles ?? 1).toNumber()) : 0, limitedBy: trips === 0 ? null : byWeight.gt(byVolume) ? "Nutzlast" : "Ladevolumen" };
}
