import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/layout";
import { ResourceForm } from "@/components/resource-form";
import { requireCtx } from "@/lib/server/context";
import type { SP } from "@/lib/server/page";
import { canRes, metaFor } from "@/lib/server/resource-service";
import { getResource } from "@/modules/registry";
export default async function Page({ params, searchParams }: { params: Promise<{ resource: string }>; searchParams: SP }) {
  const ctx = await requireCtx(); const d = getResource((await params).resource); if (!d || d.noCreate) notFound(); if (d.createHref && d.createHref !== `/${d.slug}/neu`) redirect(d.createHref); if (!canRes(ctx, d, "create")) redirect("/kein-zugriff"); const sp = await searchParams; const ret = typeof sp.zurueck === "string" && /^\/[^/\\]/.test(sp.zurueck) ? sp.zurueck : undefined;
  return <><PageHeader title={`${d.label.one} anlegen`} back={{ href: ret ?? `/${d.slug}`, label: ret ? "Zurück" : d.label.many }} /><ResourceForm meta={metaFor(ctx, d)} initial={Object.fromEntries(Object.entries(sp).filter(([k, v]) => typeof v === "string" && d.fields.some((f) => f.name === k)))} returnTo={ret} /></>;
}
