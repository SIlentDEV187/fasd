import { describe, expect, it } from "vitest";
import { calcCleaning, calcClearance, calcLaundry } from "@/lib/calc";
import { D, totals } from "@/lib/money";
describe("Kalkulationsbeispiele aus dem Auftrag", () => {
  it("Reinigung: 3,5 h, 96 €, 120 €, 24 €", () => expect(calcCleaning({ area: 600, performanceRate: 200, setupHours: 0.5, hourlyCost: 24, material: 12, targetMargin: 20 })).toMatchObject({ personHours: "3.500", totalCost: "96.00", price: "120.00", contribution: "24.00" }));
  it("Wäscherei: 35 kg, 84 €, 96 €", () => expect(calcLaundry({ mode: "kg", grossKg: 38, tareKg: 3, pricePerKg: 2.4, deliveryFee: 12 })).toMatchObject({ netKg: "35.000", itemsNet: "84.00", totalNet: "96.00" }));
  it("Entrümpelung: 800 €, 1.000 €, 200 €", () => expect(calcClearance({ staff: 3, hoursPerPerson: 5, hourlyCost: 26, vehicleCost: 110, disposalTons: 1.2, disposalPricePerTon: 180, other: 84, targetMargin: 20 })).toMatchObject({ totalCost: "800.00", price: "1000.00", contribution: "200.00" }));
  it("Teilzahlung: 1.190 € brutto, 790 € offen", () => { const t = totals([{ net: 1000, taxRate: 19 }]); expect(t.gross).toBe("1190.00"); expect(D(t.gross).minus(400).toFixed(2)).toBe("790.00"); });
  it("Nutzlast und Ladevolumen getrennt: der größere Bedarf zählt", () => { const r = calcClearance({ staff: 2, hoursPerPerson: 1, hourlyCost: 20, volume: 10, vehicleVolume: 17, weightKg: 3000, vehiclePayloadKg: 1250, targetMargin: 10 }); expect(r.trips).toBe(3); expect(r.limitedBy).toBe("Nutzlast"); });
  it("weist ungültige Eingaben ab", () => { expect(() => calcLaundry({ mode: "kg", grossKg: 2, tareKg: 3 })).toThrow(); expect(() => calcCleaning({ area: 1, performanceRate: 0, hourlyCost: 1, targetMargin: 10 })).toThrow(); });
});
