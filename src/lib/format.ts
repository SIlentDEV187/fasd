const TZ = "Europe/Berlin";
const nf = (min: number, max: number) => new Intl.NumberFormat("de-DE", { minimumFractionDigits: min, maximumFractionDigits: max });
const cur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const cur0 = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
type V = string | number | null | undefined;
const none = (v: unknown) => v === null || v === undefined || v === "";
export const fmtMoney = (v: V) => (none(v) ? "–" : cur.format(Number(v)));
export const fmtMoney0 = (v: V) => (none(v) ? "–" : cur0.format(Number(v)));
export const fmtNumber = (v: V, digits = 2) => (none(v) ? "–" : nf(0, digits).format(Number(v)));
export const fmtPercent = (v: V, digits = 1) => (none(v) ? "–" : `${nf(0, digits).format(Number(v))} %`);
const asDate = (v: string | Date) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00Z`) : new Date(v));
const df = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat("de-DE", { timeZone: TZ, ...o }); return (v: string | Date | null | undefined) => (v ? f.format(asDate(v)) : "–"); };
export const fmtDate = df({ day: "2-digit", month: "2-digit", year: "numeric" });
export const fmtDateTime = df({ day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const fmtTime = df({ hour: "2-digit", minute: "2-digit" });
export const fmtWeekday = df({ weekday: "short", day: "2-digit", month: "2-digit" });
export const fmtMinutes = (m: number) => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, "0")} h`;
/** Heutiges Datum in Berlin als YYYY-MM-DD */
export const todayISO = (d = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(d);
