import "server-only";
import { and, asc, count, desc, eq, getTableColumns, gte, ilike, inArray, isNotNull, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { getTableConfig, type PgColumn } from "drizzle-orm/pg-core";
import { auditLogs, memberships } from "@/db/schema";
import { AppError, forbidden, notFound, translateError } from "@/lib/errors";
import { zodForFields, type Field, type ListResult, type ListRow, type ResourceMeta } from "@/lib/fields";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { label } from "@/lib/labels";
import type { Permission, PermissionAction, Scope } from "@/lib/permissions";
import { getResource } from "@/modules/registry";
import { parseInput } from "./command";
import { can, scopeOf, type Ctx } from "./context";
import { withTenant, type Row, type Tx } from "./db";
import { nextNumber } from "./numbering";
import type { ResourceDef } from "./resource";

export function resourceOr404(slug: string): ResourceDef { const d = getResource(slug); if (!d) throw notFound("Bereich"); return d; }
const perm = (d: ResourceDef, a: PermissionAction) => `${d.permission}:${d.writeAction && a !== "view" && a !== "export" ? d.writeAction : a}` as Permission;
export const canRes = (ctx: Ctx, d: ResourceDef, a: PermissionAction) => !ctx.customerId && can(ctx, perm(d, a));
const col = (d: ResourceDef, name: string): PgColumn => { const c = getTableColumns(d.table)[name]; if (!c) throw new AppError(`Unbekanntes Feld: ${name}`, 400); return c as PgColumn; };
export const visibleFields = (ctx: Ctx, d: ResourceDef) => d.fields.filter((f) => !f.permission || can(ctx, f.permission as Permission));

/** Kombiniert Rechteumfang, Mitgliedschaftsgrenzen (Niederlassung, Geschäftsbereich) und Basisfilter. */
export function accessFilter(ctx: Ctx, d: ResourceDef, action: PermissionAction = "view"): SQL | undefined {
  const scope: Scope | null = ctx.customerId ? null : scopeOf(ctx, perm(d, action));
  if (!scope) throw forbidden();
  const cols = getTableColumns(d.table) as Record<string, PgColumn>;
  const parts: Array<SQL | undefined> = [d.baseFilter?.(ctx)];
  if (scope !== "all") {
    const s = d.scope?.(ctx, scope);
    if (s === "deny") throw forbidden();
    // Ausfallsicher: ohne definierte Einschränkung wird verweigert, nicht freigegeben
    if (s) parts.push(s); else if (!(scope === "branch" && (cols.branchId || d.shared))) throw forbidden();
  }
  if (ctx.branchIds.length && cols.branchId) parts.push(or(inArray(cols.branchId, ctx.branchIds), isNull(cols.branchId)));
  else if (scope === "branch" && !ctx.branchIds.length && cols.branchId && !d.scope) throw new AppError("Ihrem Zugang ist noch keine Niederlassung zugeordnet.", 403);
  if (ctx.divisions.length && cols.division) parts.push(or(inArray(cols.division, ctx.divisions), isNull(cols.division)));
  return and(...parts);
}

export interface ListParams { q?: string; sort?: string; dir?: "asc" | "desc"; page?: number; pageSize?: number; filters?: Record<string, unknown>; archived?: boolean; ids?: string[]; ignoreUi?: boolean }

function filterSql(d: ResourceDef, fields: Field[], filters: Record<string, unknown>): SQL[] {
  const allowed = new Set([...fields.map((f) => f.name), ...(d.columns ?? []), "id", "createdAt"]);
  return Object.entries(filters).flatMap(([k, v]): SQL[] => {
    if (v === "" || v === null || v === undefined) return [];
    if (!allowed.has(k) && !getTableConfig(d.table).foreignKeys.some((x) => x.reference().columns.some((c) => c === col(d, k)))) throw new AppError(`Nach „${k}“ kann nicht gefiltert werden.`);
    const c = col(d, k);
    if (v === "__leer") return [isNull(c)];
    if (v === "__gesetzt") return [isNotNull(c)];
    if (Array.isArray(v)) return v.length ? [c.columnType === "PgArray" ? sql`${c} && ${sql.param(v, c)}` : inArray(c, v as string[])] : [];
    if (typeof v === "object") {
      const r = v as { from?: string; to?: string; lt?: string; gt?: string }; const o: SQL[] = []; const isTs = c.columnType === "PgTimestamp";
      const bound = (x: string, end = false) => (isTs ? sql`((${x}::date + ${end ? 1 : 0})::timestamp at time zone 'Europe/Berlin')` : x);
      if (r.from) o.push(gte(c, bound(r.from))); if (r.to) o.push(isTs ? sql`${c} < ${bound(r.to, true)}` : lte(c, r.to)); if (r.lt) o.push(sql`${c} < ${r.lt}`); if (r.gt) o.push(sql`${c} > ${r.gt}`);
      return o;
    }
    if (c.columnType === "PgArray") return [sql`${v} = any(${c})`];
    return [eq(c, v as string)];
  });
}
function searchSql(d: ResourceDef, fields: Field[], q: string): SQL | undefined {
  const parts: SQL[] = [];
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const text = fields.filter((f) => f.search || ["text", "email", "phone"].includes(f.type)).map((f) => f.name);
  for (const n of new Set([d.titleField, "number", ...text])) { const c = (getTableColumns(d.table) as Record<string, PgColumn>)[n]; if (c?.dataType === "string" && c.columnType === "PgText") parts.push(ilike(c, like)); }
  for (const f of fields) if (f.type === "relation" && f.search && f.relation && f.relation !== "benutzer") { const r = getResource(f.relation)!; const id = col(r, "id"); parts.push(sql`${col(d, f.name)} in (select ${id} from ${r.table} where ${ilike(col(r, r.titleField), like)})`); }
  return or(...parts);
}

export async function resolveLabels(tx: Tx, fields: Field[], data: Row[]): Promise<Array<Record<string, string>>> {
  const out = data.map(() => ({}) as Record<string, string>);
  await Promise.all(fields.filter((f) => f.type === "relation" && f.relation).map(async (f) => {
    const ids = [...new Set(data.map((r) => r[f.name]).filter(Boolean) as string[])];
    if (!ids.length) return;
    const map = new Map<string, string>();
    if (f.relation === "benutzer") for (const m of await tx.select({ id: memberships.userId, n: memberships.displayName }).from(memberships).where(inArray(memberships.userId, ids))) map.set(m.id, m.n);
    else { const r = getResource(f.relation!); if (!r) throw new Error(`Relation ${f.relation} nicht registriert`); for (const x of await tx.select({ id: col(r, "id"), n: titleSql(r) }).from(r.table).where(inArray(col(r, "id"), ids))) map.set(x.id as string, String(x.n)); }
    data.forEach((r, i) => { const l = map.get(r[f.name] as string); if (l) out[i]![f.name] = l; });
  }));
  return out;
}
export function titleSql(d: ResourceDef): SQL { const c = getTableColumns(d.table) as Record<string, PgColumn>; return d.slug === "mitarbeiter" || d.slug === "ansprechpartner" ? sql`concat_ws(' ', ${c.firstName}, ${c.lastName})` : sql`${col(d, d.titleField)}`; }

function toRow(d: ResourceDef, fields: Field[], r: Row, labels: Record<string, string>): ListRow {
  const values: Row = { createdAt: r.createdAt, updatedAt: r.updatedAt };
  if (r.number !== undefined) values.number = r.number;
  for (const f of fields) values[f.name] = r[f.name];
  return { id: r.id as string, archivedAt: (r.archivedAt as Date | null)?.toISOString() ?? null, labels, values: JSON.parse(JSON.stringify(values)) as Row };
}

export async function listTx(tx: Tx, ctx: Ctx, d: ResourceDef, p: ListParams, action: PermissionAction = "view"): Promise<ListResult> {
  const fields = visibleFields(ctx, d); const cols = getTableColumns(d.table) as Record<string, PgColumn>;
  const pageSize = Math.min(Math.max(p.pageSize ?? 25, 1), action === "export" ? 10_000 : 200); const page = Math.max(p.page ?? 1, 1);
  const where = and(accessFilter(ctx, d, "view"), action === "export" ? accessFilter(ctx, d, "export") : undefined, p.archived ? isNotNull(cols.archivedAt!) : isNull(cols.archivedAt!), ...filterSql(d, fields, p.filters ?? {}), p.q ? searchSql(d, fields, p.q) : undefined, p.ids?.length ? inArray(cols.id!, p.ids) : undefined,
    !p.ignoreUi && ctx.ui.branchId && cols.branchId ? or(eq(cols.branchId, ctx.ui.branchId), isNull(cols.branchId)) : undefined, !p.ignoreUi && ctx.ui.division && cols.division ? eq(cols.division, ctx.ui.division) : undefined);
  const sort = p.sort && (fields.some((f) => f.name === p.sort) || ["createdAt", "number"].includes(p.sort)) ? p.sort : (d.defaultSort?.field ?? "createdAt");
  const dir = p.sort ? (p.dir ?? "asc") : (d.defaultSort?.dir ?? "desc");
  const sortCol = col(d, sort);
  const data = (await tx.select().from(d.table).where(where).orderBy(dir === "asc" ? asc(sortCol) : sql`${sortCol} desc nulls last`, desc(cols.id!)).limit(pageSize).offset((page - 1) * pageSize)) as Row[];
  const sumSel = Object.fromEntries((d.sums ?? []).filter((s) => fields.some((f) => f.name === s)).map((s) => [s, sql<string>`coalesce(sum(${col(d, s)}), 0)::text`]));
  const [agg] = await tx.select({ n: count(), ...sumSel }).from(d.table).where(where);
  const labels = await resolveLabels(tx, fields, data);
  const { n, ...sums } = agg as { n: number } & Record<string, string>;
  return { rows: data.map((r, i) => toRow(d, fields, r, labels[i]!)), total: n, page, pageSize, sums: Object.keys(sums).length ? sums : undefined };
}
export const list = (ctx: Ctx, slug: string, p: ListParams) => withTenant(ctx, (tx) => listTx(tx, ctx, resourceOr404(slug), p)).catch((e) => { throw translateError(e); });

export async function getRow(tx: Tx, ctx: Ctx, d: ResourceDef, id: string, action: PermissionAction = "view"): Promise<Row> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound(d.label.one);
  const [r] = await tx.select().from(d.table).where(and(eq(col(d, "id"), id), accessFilter(ctx, d, action)));
  if (!r) throw notFound(d.label.one);
  return r as Row;
}
export async function getDetail(ctx: Ctx, slug: string, id: string) {
  const d = resourceOr404(slug);
  return withTenant(ctx, async (tx) => { const row = await getRow(tx, ctx, d, id); const fields = visibleFields(ctx, d); const [labels] = await resolveLabels(tx, fields, [row]); return { def: d, row, labels: labels!, list: toRow(d, fields, row, labels!) }; });
}

export async function saveTx(tx: Tx, ctx: Ctx, d: ResourceDef, raw: unknown, id?: string): Promise<Row> {
  if (id ? d.noEdit : d.noCreate) throw forbidden("Dieser Datensatz wird ausschließlich über den Fachprozess geändert.");
  const writable = visibleFields(ctx, d).filter((f) => !f.readOnly && !(id && f.createOnly));
  const body = (raw ?? {}) as Row;
  const fields = id ? writable.filter((f) => f.name in body) : writable;
  let values = parseInput(zodForFields(fields), Object.fromEntries(fields.map((f) => [f.name, f.name in body ? body[f.name] : f.default]))) as Row;
  // Leere Optionalfelder beim Anlegen weglassen, damit DB-Standardwerte greifen
  if (!id) values = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null && v !== undefined));
  let existing: Row | undefined;
  if (id) {
    existing = await getRow(tx, ctx, d, id, "edit");
    const e = d.editable?.(existing); if (typeof e === "string") throw new AppError(e, 409);
    if (body.expectedUpdatedAt && new Date(body.expectedUpdatedAt as string).getTime() !== (existing.updatedAt as Date).getTime()) throw new AppError("Der Datensatz wurde zwischenzeitlich von jemand anderem geändert. Bitte neu laden.", 409, undefined, "veraltet");
    for (const [k, v] of Object.entries(values)) if (v === null && col(d, k).notNull) throw new AppError("Bitte prüfen Sie die Eingaben.", 422, { [k]: "Pflichtangabe" });
  } else if (!canRes(ctx, d, "create")) throw forbidden();
  // Verknüpfungen müssen für den Benutzer sichtbar sein (nicht nur im selben Mandanten liegen)
  for (const f of fields) { const v = values[f.name]; if (f.type === "relation" && v && v !== existing?.[f.name]) await assertVisible(tx, ctx, f, v as string); }
  if (d.prepare) values = await d.prepare({ ctx, tx, values, existing });
  let row: Row;
  if (id) { if (!Object.keys(values).length) return existing!; [row] = (await tx.update(d.table).set(values).where(eq(col(d, "id"), id)).returning()) as [Row]; }
  else {
    if (d.numbering) values[d.numbering.field ?? "number"] ??= await nextNumber(tx, d.numbering.key, d.numbering.prefix);
    if ("branchId" in getTableColumns(d.table) && !values.branchId && ctx.branchIds.length === 1) values.branchId = ctx.branchIds[0];
    [row] = (await tx.insert(d.table).values(values).returning()) as [Row];
  }
  if (!id && accessFilter(ctx, d, "create")) await getRow(tx, ctx, d, row.id as string, "create").catch(() => { throw forbidden("Der Datensatz läge außerhalb Ihres Zuständigkeitsbereichs."); });
  await d.afterSave?.({ ctx, tx, row, created: !id });
  return row;
}
async function assertVisible(tx: Tx, ctx: Ctx, f: Field, id: string) {
  if (f.relation === "benutzer") { const [m] = await tx.select({ id: memberships.id }).from(memberships).where(and(eq(memberships.userId, id), isNull(memberships.customerId))); if (!m) throw new AppError("Bitte prüfen Sie die Eingaben.", 422, { [f.name]: "Unbekannter Zugang" }); return; }
  const r = getResource(f.relation!)!;
  const [x] = await tx.select({ id: col(r, "id") }).from(r.table).where(and(eq(col(r, "id"), id), canRes(ctx, r, "view") ? accessFilter(ctx, r) : undefined));
  if (!x) throw new AppError("Bitte prüfen Sie die Eingaben.", 422, { [f.name]: `${f.label}: Auswahl ist nicht verfügbar` });
}
const guard = <T>(p: Promise<T>) => p.catch((e: unknown) => { throw translateError(e); });
export const save = (ctx: Ctx, slug: string, raw: unknown, id?: string) => guard(withTenant({ ...ctx, context: `${slug}.${id ? "bearbeiten" : "anlegen"}` }, (tx) => saveTx(tx, ctx, resourceOr404(slug), raw, id)));

export const setArchived = (ctx: Ctx, slug: string, ids: string[], archived: boolean) => guard(withTenant({ ...ctx, context: `${slug}.archivieren` }, async (tx) => {
  const d = resourceOr404(slug); if (d.noArchive) throw forbidden("Archivieren ist hier nicht vorgesehen.");
  const res = await tx.update(d.table).set({ archivedAt: archived ? new Date() : null } as never).where(and(inArray(col(d, "id"), ids), accessFilter(ctx, d, "archive"))).returning({ id: col(d, "id") });
  if (!res.length) throw notFound(d.label.one);
  return { count: res.length };
}));

export async function lookup(ctx: Ctx, slug: string, q: string, ids?: string[]): Promise<Array<{ value: string; label: string; hint?: string }>> {
  if (ctx.customerId) throw forbidden();
  return withTenant(ctx, async (tx) => {
    if (slug === "benutzer") return tx.select({ value: memberships.userId, label: memberships.displayName }).from(memberships).where(and(eq(memberships.isSystem, false), isNull(memberships.customerId), eq(memberships.status, "active"), q ? ilike(memberships.displayName, `%${q}%`) : undefined, ids?.length ? inArray(memberships.userId, ids) : undefined)).orderBy(asc(memberships.displayName)).limit(30);
    const d = resourceOr404(slug); const c = getTableColumns(d.table) as Record<string, PgColumn>;
    const r = await tx.select({ value: c.id!, label: titleSql(d), hint: c.number ?? sql<string>`''` }).from(d.table).where(and(accessFilter(ctx, d), isNull(c.archivedAt!), q ? or(searchSql(d, visibleFields(ctx, d), q), ilike(titleSql(d) as unknown as PgColumn, `%${q}%`)) : undefined, ids?.length ? inArray(c.id!, ids) : undefined)).orderBy(asc(titleSql(d))).limit(30);
    return r.map((x) => ({ value: x.value as string, label: String(x.label), hint: d.titleField === "number" ? undefined : ((x.hint as string) || undefined) }));
  });
}

export async function history(ctx: Ctx, slug: string, id: string) {
  const d = resourceOr404(slug); const table = getTableConfig(d.table).name;
  return withTenant(ctx, async (tx) => {
    await getRow(tx, ctx, d, id); const vis = new Set(visibleFields(ctx, d).map((f) => col(d, f.name).name)); const names = new Map(d.fields.map((f) => [col(d, f.name).name, f]));
    const r = await tx.select({ id: auditLogs.id, at: auditLogs.at, action: auditLogs.action, changes: auditLogs.changes, context: auditLogs.context, user: memberships.displayName }).from(auditLogs).leftJoin(memberships, eq(memberships.userId, auditLogs.userId)).where(and(eq(auditLogs.entityType, table), eq(auditLogs.entityId, id))).orderBy(desc(auditLogs.id)).limit(100);
    return r.map((e) => ({ id: e.id, at: e.at.toISOString(), action: e.action, user: e.user ?? "System", context: e.context, changes: Object.entries(e.changes ?? {}).filter(([k]) => vis.has(k)).map(([k, [a, b]]) => ({ field: names.get(k)?.label ?? k, from: display(names.get(k), a), to: display(names.get(k), b) })) }));
  });
}
export function display(f: Field | undefined, v: unknown): string {
  if (v === null || v === undefined || v === "") return "–";
  if (typeof v === "boolean") return v ? "Ja" : "Nein";
  if (Array.isArray(v)) return v.map((x) => label(x)).join(", ");
  switch (f?.type) { case "date": return fmtDate(v as string); case "datetime": return fmtDateTime(v as string); case "select": return f.options?.find((o) => o.value === v)?.label ?? label(v); case "money": case "number": case "percent": return Number(v).toLocaleString("de-DE", { minimumFractionDigits: f.type === "money" ? 2 : 0, maximumFractionDigits: 3 }); default: return typeof v === "object" ? "…" : String(v); }
}

export function metaFor(ctx: Ctx, d: ResourceDef): ResourceMeta {
  const fields = visibleFields(ctx, d);
  return { slug: d.slug, label: d.label, description: d.description, titleField: d.titleField, fields, columns: d.columns ?? fields.filter((f) => f.list).map((f) => f.name), defaultSort: d.defaultSort ?? { field: "createdAt", dir: "desc" }, quickFilters: d.quickFilters, bulk: d.bulk, createHref: d.createHref, can: { create: !d.noCreate && canRes(ctx, d, "create"), edit: !d.noEdit && canRes(ctx, d, "edit"), archive: !d.noArchive && canRes(ctx, d, "archive"), export: canRes(ctx, d, "export") } };
}
/** CSV nach deutscher Excel-Konvention; Formelinjektion wird neutralisiert. */
export async function exportCsv(ctx: Ctx, slug: string, p: ListParams): Promise<string> {
  const d = resourceOr404(slug);
  if (!canRes(ctx, d, "export")) throw forbidden();
  const r = await withTenant({ ...ctx, context: `${slug}.export` }, (tx) => listTx(tx, ctx, d, { ...p, page: 1, pageSize: 10_000 }, "export"));
  const fields = visibleFields(ctx, d); const hasNo = r.rows[0]?.values.number !== undefined && !fields.some((f) => f.name === "number");
  const esc = (v: string) => { const s = /^[=+\-@\t\r]/.test(v) && !/^-?[\d.,]+$/.test(v) ? `'${v}` : v; return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  const lines = [[...(hasNo ? ["Nummer"] : []), ...fields.map((f) => f.label)], ...r.rows.map((x) => [...(hasNo ? [String(x.values.number)] : []), ...fields.map((f) => x.labels[f.name] ?? (x.values[f.name] == null ? "" : display(f, x.values[f.name])))])];
  return "\uFEFF" + lines.map((l) => l.map(esc).join(";")).join("\r\n");
}
