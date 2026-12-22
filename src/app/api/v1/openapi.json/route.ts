import { z } from "zod";
import { zodForFields } from "@/lib/fields";
import { api } from "@/lib/server/api";
import { can } from "@/lib/server/context";
import { canRes, visibleFields } from "@/lib/server/resource-service";
import { allCommands, allResources } from "@/modules/registry";
const js = (s: z.ZodType) => { const { $schema: _s, ...r } = z.toJSONSchema(s, { unrepresentable: "any", io: "input" }) as Record<string, unknown>; return r; };
const ref = { "4XX": { description: "Fachlicher Fehler", content: { "application/json": { schema: { $ref: "#/components/schemas/Fehler" } } } } };
/** OpenAPI 3.1 – aus Registry erzeugt, enthält nur für den Benutzer zulässige Operationen. */
export const GET = api(async ({ ctx }) => {
  const paths: Record<string, unknown> = {};
  for (const d of allResources()) { if (!canRes(ctx, d, "view")) continue; const f = visibleFields(ctx, d).filter((x) => !x.readOnly); const content = { "application/json": { schema: js(zodForFields(f)) } }; const tags = [d.label.many];
    paths[`/api/v1/${d.slug}`] = { get: { tags, summary: `${d.label.many} auflisten`, parameters: ["q", "sort", "dir", "page", "pageSize", "filters", "archived"].map((n) => ({ name: n, in: "query", schema: { type: "string" } })), responses: { 200: { description: "Seite mit rows, total, page, pageSize" }, ...ref } }, ...(d.noCreate || !canRes(ctx, d, "create") ? {} : { post: { tags, summary: `${d.label.one} anlegen`, requestBody: { required: true, content }, responses: { 201: { description: "Angelegt" }, ...ref } } }) };
    paths[`/api/v1/${d.slug}/{id}`] = { parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }], get: { tags, summary: `${d.label.one} lesen`, responses: { 200: { description: "Datensatz" }, ...ref } }, ...(d.noEdit || !canRes(ctx, d, "edit") ? {} : { patch: { tags, summary: `${d.label.one} ändern`, requestBody: { required: true, content }, responses: { 200: { description: "Geändert" }, ...ref } } }) }; }
  for (const c of allCommands()) { if (c.permission && !can(ctx, c.permission)) continue; if ((c.audience === "portal") !== Boolean(ctx.customerId)) continue; paths[`/api/v1/commands/${c.name}`] = { post: { tags: ["Befehle"], summary: c.title, description: c.permission ? `Recht: ${c.permission}` : undefined, parameters: [{ name: "Idempotency-Key", in: "header", schema: { type: "string", maxLength: 100 } }], requestBody: { required: true, content: { "application/json": { schema: js(c.input) } } }, responses: { 200: { description: "Ergebnis" }, ...ref } } }; }
  return { openapi: "3.1.0", info: { title: "Betriebszentrale API", version: "1.0.0", description: "Sitzungsbasierte REST-API. Schreibende Anfragen nur von derselben Herkunft." }, components: { schemas: { Fehler: { type: "object", properties: { error: { type: "object", properties: { message: { type: "string" }, code: { type: "string" }, fields: { type: "object", additionalProperties: { type: "string" } } } } } } } }, paths };
});
