import { z } from "zod";
/** Isomorphe Felddefinition: treibt Formular, Tabelle, Validierung, API und OpenAPI. */
export type FieldType = "text" | "textarea" | "number" | "integer" | "money" | "percent" | "date" | "datetime" | "time" | "boolean" | "select" | "relation" | "email" | "phone" | "url" | "tags" | "multiselect";
export interface Field {
  name: string; label: string; type: FieldType; required?: boolean; options?: Array<{ value: string; label: string }>;
  /** Zielressource (Slug); "benutzer" verweist auf Zugänge */ relation?: string;
  group?: string; help?: string; unit?: string; default?: unknown; readOnly?: boolean; /** nur beim Anlegen änderbar */ createOnly?: boolean; hidden?: boolean; full?: boolean; badge?: boolean; min?: number; max?: number; /** in Suche einbeziehen */ search?: boolean; /** als Tabellenspalte standardmäßig sichtbar */ list?: boolean; filter?: boolean; permission?: string;
}
const empty = (v: unknown) => (v === "" || v === undefined ? null : v);
export function zodForField(f: Field): z.ZodType {
  const req = `${f.label} ist eine Pflichtangabe`;
  let s: z.ZodType;
  switch (f.type) {
    case "number": case "money": case "percent": case "integer": {
      let n = z.coerce.number(`${f.label}: bitte eine Zahl eingeben`); if (f.type === "integer") n = n.int(`${f.label}: bitte eine ganze Zahl eingeben`);
      n = n.min(f.min ?? (f.type === "integer" ? -1_000_000 : 0), `${f.label}: Wert ist zu klein`).max(f.max ?? 99_999_999, `${f.label}: Wert ist zu groß`);
      s = f.type === "integer" ? n : n.transform(String); break;
    }
    case "date": s = z.iso.date(`${f.label}: ungültiges Datum`); break;
    case "datetime": s = z.coerce.date(`${f.label}: ungültiger Zeitpunkt`); break;
    case "time": s = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, `${f.label}: ungültige Uhrzeit`); break;
    case "boolean": return z.preprocess((v) => v === true || v === "true", z.boolean());
    case "select": s = z.enum(f.options!.map((o) => o.value) as [string, ...string[]], req); break;
    case "relation": s = z.uuid(`${f.label}: bitte auswählen`); break;
    case "email": s = z.email(`${f.label}: ungültige E-Mail-Adresse`).max(254); break;
    case "url": s = z.url(`${f.label}: ungültige Adresse (mit https://)`).max(500).refine((v) => /^https?:/.test(v), "Nur http(s)-Adressen"); break;
    case "phone": s = z.string().trim().regex(/^[+()\d\s/.-]{4,30}$/, `${f.label}: ungültige Telefonnummer`); break;
    case "tags": case "multiselect": return z.preprocess((v) => (Array.isArray(v) ? v : typeof v === "string" ? v.split(",").map((x) => x.trim()).filter(Boolean) : []), z.array(f.type === "multiselect" && f.options ? z.enum(f.options.map((o) => o.value) as [string, ...string[]]) : z.string().max(80)).max(50));
    default: s = z.string().trim().max(f.type === "textarea" ? 10_000 : 300);
  }
  return f.required ? z.preprocess((v) => empty(v) ?? undefined, z.any().refine((v) => v !== undefined, req).pipe(s)) : z.preprocess(empty, s.nullable());
}
export const zodForFields = (fields: Field[]) => z.object(Object.fromEntries(fields.map((f) => [f.name, zodForField(f)])));

export interface ActionMeta { command: string; label: string; variant?: "primary" | "secondary" | "danger"; confirm?: string; fields?: Field[]; input?: Record<string, unknown>; /** nach Erfolg zu dieser Adresse; {id} etc. aus Ergebnis */ redirect?: string; success?: string; disabledReason?: string }
export interface ResourceMeta {
  slug: string; label: { one: string; many: string }; titleField: string; fields: Field[]; columns: string[]; defaultSort: { field: string; dir: "asc" | "desc" };
  can: { create: boolean; edit: boolean; archive: boolean; export: boolean }; quickFilters?: Array<{ label: string; filters: Record<string, unknown> }>; bulk?: Array<{ command: string; label: string; confirm?: string }>; icon?: string; description?: string; createHref?: string;
}
export type ListRow = { id: string; archivedAt: string | null; labels: Record<string, string>; values: Record<string, unknown> };
export type ListResult = { rows: ListRow[]; total: number; page: number; pageSize: number; sums?: Record<string, string> };
