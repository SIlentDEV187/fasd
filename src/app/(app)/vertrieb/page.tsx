import { asc, isNull } from "drizzle-orm";
import Link from "next/link";
import { PageHeader } from "@/components/layout";
import { Kanban } from "@/components/kanban";
import { buttonStyle } from "@/components/button-style";
import { pipelineStages } from "@/db/schema";
import { can, requireCtx } from "@/lib/server/context";
import { withTenant } from "@/lib/server/db";
import { listTx, resourceOr404 } from "@/lib/server/resource-service";
export const metadata = { title: "Vertrieb" };
export default async function Page() {
  const ctx = await requireCtx("leads:view"); const { stages, res } = await withTenant(ctx, async (tx) => ({ stages: await tx.select().from(pipelineStages).where(isNull(pipelineStages.archivedAt)).orderBy(asc(pipelineStages.position)), res: await listTx(tx, ctx, resourceOr404("interessenten"), { pageSize: 200, sort: "createdAt", dir: "desc" }) }));
  return <><PageHeader title="Vertriebspipeline" actions={<><Link href="/interessenten" className={buttonStyle()}>Tabellenansicht</Link>{can(ctx, "leads:create") && <Link href="/interessenten/neu" className={buttonStyle({ variant: "primary" })}>Anfrage erfassen</Link>}</>} description={res.total > 200 ? "Es werden die 200 neuesten Anfragen gezeigt. Ältere finden Sie in der Tabellenansicht." : undefined} /><Kanban editable={can(ctx, "leads:edit")} stages={stages.map((s) => ({ id: s.id, name: s.name, kind: s.kind, probability: s.probability }))} cards={res.rows.map((r) => ({ id: r.id, number: String(r.values.number), title: String(r.values.title), who: r.labels.customerId ?? (r.values.companyName as string) ?? (r.values.contactName as string) ?? "Ohne Namen", value: r.values.estimatedValue as string | null, priority: String(r.values.priority), division: String(r.values.division), stageId: String(r.values.stageId), followUp: r.values.followUpAt as string | null, owner: r.labels.responsibleId ?? null }))} /></>;
}
