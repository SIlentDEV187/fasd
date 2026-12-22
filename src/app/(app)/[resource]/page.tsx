import Link from "next/link";
import { notFound } from "next/navigation";
import { DataTable } from "@/components/data-table";
import { PageHeader } from "@/components/layout";
import { buttonStyle } from "@/components/button-style";
import { requireCtx } from "@/lib/server/context";
import { tableState, type SP } from "@/lib/server/page";
import { canRes, metaFor } from "@/lib/server/resource-service";
import { getResource } from "@/modules/registry";
import { redirect } from "next/navigation";
type P = { params: Promise<{ resource: string }>; searchParams: SP };
export const generateMetadata = async ({ params }: P) => ({ title: getResource((await params).resource)?.label.many });
export default async function Page({ params, searchParams }: P) {
  const ctx = await requireCtx(); const d = getResource((await params).resource); if (!d) notFound(); if (!canRes(ctx, d, "view")) redirect("/kein-zugriff"); const meta = metaFor(ctx, d);
  return <><PageHeader title={d.label.many} description={d.description} actions={meta.can.create && <Link href={d.createHref ?? `/${d.slug}/neu`} className={buttonStyle({ variant: "primary" })}>{d.label.one} anlegen</Link>} /><DataTable key={d.slug} meta={meta} initial={tableState(await searchParams)} urlState /></>;
}
