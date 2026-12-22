import { api } from "@/lib/server/api";
import { forbidden } from "@/lib/errors";
import { canRes, listTx } from "@/lib/server/resource-service";
import { withTenant } from "@/lib/server/db";
import { getResource } from "@/modules/registry";
const SEARCHED = ["kunden", "ansprechpartner", "objekte", "auftraege", "angebote", "rechnungen", "vertraege", "einsaetze", "interessenten", "mitarbeiter", "waescheauftraege", "entruempelungsprojekte", "fahrzeuge", "lagerartikel"];
/** Globale Suche: nutzt dieselben Zugriffsfilter wie die Listen. */
export const GET = api(async ({ req, ctx }) => {
  if (ctx.customerId) throw forbidden(); const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100); if (q.length < 2) return [];
  return withTenant(ctx, async (tx) => { const out = []; for (const slug of SEARCHED) { const d = getResource(slug); if (!d || !canRes(ctx, d, "view")) continue; try { const r = await listTx(tx, ctx, d, { q, pageSize: 5, ignoreUi: true }); if (r.rows.length) out.push({ slug, label: d.label.many, items: r.rows.map((x) => ({ id: x.id, title: slug === "mitarbeiter" || slug === "ansprechpartner" ? `${x.values.firstName ?? ""} ${x.values.lastName}` : String(x.values[d.titleField] ?? "Entwurf"), hint: [x.values.title, x.labels.customerId, x.values.city].filter(Boolean).join(" · ") || String(x.values.number ?? "") })) }); } catch (e) { if ((e as { status?: number }).status !== 403) throw e; } } return out; });
});
