import { RecordPage } from "@/components/record-page";
import { requireCtx } from "@/lib/server/context";
import type { SP } from "@/lib/server/page";
export default async function Page({ params, searchParams }: { params: Promise<{ resource: string; id: string }>; searchParams: SP }) { const ctx = await requireCtx(); const { resource, id } = await params; const { tab } = await searchParams; return <RecordPage key={id} ctx={ctx} slug={resource} id={id} tab={typeof tab === "string" ? tab : undefined} />; }
