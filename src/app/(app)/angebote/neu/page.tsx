import { PageHeader } from "@/components/layout";
import { QuoteEditor } from "@/components/quote-editor";
import { requireCtx } from "@/lib/server/context";
import type { SP } from "@/lib/server/page";
import { editorData } from "@/modules/sales/editor-data";
export const metadata = { title: "Angebot erstellen" };
export default async function Page({ searchParams }: { searchParams: SP }) { const ctx = await requireCtx("quotes:create"); const sp = await searchParams; const s = (k: string) => (typeof sp[k] === "string" && /^[0-9a-f-]{36}$/.test(sp[k] as string) ? (sp[k] as string) : undefined); const d = await editorData(ctx, { customerId: s("customerId"), propertyId: s("propertyId"), leadId: s("leadId") }); return <><PageHeader title="Angebot erstellen" back={{ href: "/angebote", label: "Angebote" }} /><QuoteEditor {...d} /></>; }
