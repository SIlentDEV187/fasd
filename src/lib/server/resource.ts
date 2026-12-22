import "server-only";
import type { SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { ActionMeta, Field, ResourceMeta } from "@/lib/fields";
import type { PermissionResource, Scope } from "@/lib/permissions";
import type { Ctx } from "./context";
import type { Row, Tx } from "./db";

export type AnyTable = PgTable & Record<string, PgColumn>;
export interface RelatedDef { slug: string; field: string; label?: string; /** Vorbelegung beim Anlegen */ create?: boolean }
export interface ResourceDef {
  slug: string; table: AnyTable; permission: PermissionResource; /** abweichendes Recht fürs Bearbeiten, z. B. "manage" */ writeAction?: "manage"; label: { one: string; many: string }; description?: string;
  titleField: string; subtitle?: (row: Row, labels: Record<string, string>) => string; fields: Field[]; columns?: string[]; defaultSort?: { field: string; dir: "asc" | "desc" };
  numbering?: { key: string; prefix: string; field?: string }; noCreate?: boolean; noEdit?: boolean; noArchive?: boolean; createHref?: string;
  /** Zusätzliche Zeilenfilterung nach Rechteumfang. Für "own"/"team" zwingend, sonst wird der Zugriff verweigert. */
  scope?: (ctx: Ctx, scope: Scope) => SQL | undefined | "deny";
  /** Stammdaten ohne Niederlassungsbezug: bei Umfang "branch" vollständig sichtbar */
  shared?: boolean;
  baseFilter?: (ctx: Ctx) => SQL | undefined;
  prepare?: (a: { ctx: Ctx; tx: Tx; values: Row; existing?: Row }) => Promise<Row> | Row;
  afterSave?: (a: { ctx: Ctx; tx: Tx; row: Row; created: boolean }) => Promise<void>;
  /** Bearbeiten nur, wenn true/kein Text zurückgegeben wird; Text = Begründung */
  editable?: (row: Row) => true | string;
  related?: RelatedDef[]; actions?: (row: Row, ctx: Ctx) => ActionMeta[]; quickFilters?: ResourceMeta["quickFilters"]; bulk?: ResourceMeta["bulk"]; sums?: string[]; statusField?: string; documents?: boolean; notes?: boolean;
}
export const defineResource = (d: ResourceDef) => d;
