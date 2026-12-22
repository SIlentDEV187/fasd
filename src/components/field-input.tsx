"use client";
import type { Field } from "@/lib/fields";
import { RelationPicker } from "./relation-picker";
import { FormField, Input, Select, Textarea } from "./ui";
/** Berliner Ortszeit <-> ISO für datetime-local */
export function toLocalInput(v: unknown): string { if (!v) return ""; const s = String(v); if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return s; const d = new Date(s); return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d).replace(" ", "T"); }
export function fromLocalInput(v: string): string | null { if (!v) return null; const guess = new Date(`${v}:00Z`); for (const off of [2, 1]) { const d = new Date(guess.getTime() - off * 3_600_000); if (toLocalInput(d.toISOString()) === v) return d.toISOString(); } return new Date(guess.getTime() - 3_600_000).toISOString(); }
/** Dezimalkomma akzeptieren */
export const parseDecimal = (v: string) => (v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v).trim();
export function FieldInput({ field: f, value, onChange, error, idPrefix = "f" }: { field: Field; value: unknown; onChange: (v: unknown) => void; error?: string; idPrefix?: string }) {
  const id = `${idPrefix}-${f.name}`; const a11y = { id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-fehler` : f.help ? `${id}-hilfe` : undefined, "aria-required": f.required || undefined } as const; const s = value === null || value === undefined ? "" : String(value);
  if (f.type === "boolean") return <div className={f.full ? "col-span-full" : ""}><label className="flex min-h-9 items-start gap-2.5 pt-1.5"><input type="checkbox" {...a11y} checked={value === true} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 accent-(--accent)" /><span><span className="font-medium">{f.label}</span>{f.help && <span id={`${id}-hilfe`} className="block text-[13px] text-muted">{f.help}</span>}</span></label>{error && <p role="alert" className="text-[13px] text-crit">{error}</p>}</div>;
  let el: React.ReactNode;
  switch (f.type) {
    case "textarea": el = <Textarea {...a11y} value={s} onChange={(e) => onChange(e.target.value)} />; break;
    case "select": el = <Select {...a11y} value={s} onChange={(e) => onChange(e.target.value || null)}><option value="">{f.required ? "Bitte wählen" : "–"}</option>{f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>; break;
    case "multiselect": { const v = Array.isArray(value) ? (value as string[]) : []; el = <div {...a11y} role="group" aria-label={f.label} className="flex flex-wrap gap-x-4 gap-y-1 pt-1">{f.options?.map((o) => <label key={o.value} className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-(--accent)" checked={v.includes(o.value)} onChange={(e) => onChange(e.target.checked ? [...v, o.value] : v.filter((x) => x !== o.value))} />{o.label}</label>)}</div>; break; }
    case "tags": el = <Input {...a11y} value={Array.isArray(value) ? value.join(", ") : s} onChange={(e) => onChange(e.target.value)} placeholder="Mit Komma trennen" />; break;
    case "relation": el = <RelationPicker id={id} resource={f.relation!} value={s || null} onChange={(v) => onChange(v)} invalid={Boolean(error)} describedBy={a11y["aria-describedby"]} />; break;
    case "date": el = <Input type="date" {...a11y} value={s.slice(0, 10)} onChange={(e) => onChange(e.target.value || null)} />; break;
    case "datetime": el = <Input type="datetime-local" {...a11y} value={toLocalInput(value)} onChange={(e) => onChange(fromLocalInput(e.target.value))} />; break;
    case "time": el = <Input type="time" {...a11y} value={s.slice(0, 5)} onChange={(e) => onChange(e.target.value || null)} />; break;
    case "money": case "number": case "percent": case "integer": el = <Input inputMode={f.type === "integer" ? "numeric" : "decimal"} {...a11y} value={s.replace(".", ",")} onChange={(e) => onChange(parseDecimal(e.target.value))} className="text-right" />; break;
    default: el = <Input type={f.type === "email" ? "email" : f.type === "phone" ? "tel" : f.type === "url" ? "url" : "text"} {...a11y} value={s} onChange={(e) => onChange(e.target.value)} />;
  }
  return <FormField label={f.label} id={id} error={error} help={f.help} required={f.required} unit={f.unit ?? (f.type === "money" ? "€" : f.type === "percent" ? "%" : undefined)} className={f.full || f.type === "textarea" ? "col-span-full" : ""}>{el}</FormField>;
}
