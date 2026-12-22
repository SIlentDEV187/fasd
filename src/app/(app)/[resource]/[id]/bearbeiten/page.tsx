import { notFound } from "next/navigation";
import { Notice, PageHeader } from "@/components/layout";
import { ResourceForm } from "@/components/resource-form";
import { requireCtx } from "@/lib/server/context";
import { pageData } from "@/lib/server/page";
import { getDetail, metaFor } from "@/lib/server/resource-service";
export default async function Page({ params }: { params: Promise<{ resource: string; id: string }> }) {
  const ctx = await requireCtx(); const { resource, id } = await params; const { def, row, list } = await pageData(getDetail(ctx, resource, id)); const meta = metaFor(ctx, def); if (!meta.can.edit) notFound(); const e = def.editable?.(row);
  return <><PageHeader title={`${def.label.one} bearbeiten`} description={String(list.values[def.titleField] ?? "")} back={{ href: `/${resource}/${id}`, label: "Zurück zum Datensatz" }} />{typeof e === "string" ? <Notice tone="warn">{e}</Notice> : <ResourceForm meta={meta} id={id} initial={list.values} />}</>;
}
