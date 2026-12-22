import { PageHeader } from "@/components/layout";
import { QuoteEditor } from "@/components/quote-editor";
import { requireCtx } from "@/lib/server/context";
import { pageData } from "@/lib/server/page";
import { editorData } from "@/modules/sales/editor-data";
export const metadata = { title: "Angebot bearbeiten" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const ctx = await requireCtx("quotes:create"); const { id } = await params; const d = await pageData(editorData(ctx, { id })); return <><PageHeader title="Angebot bearbeiten" back={{ href: `/angebote/${id}`, label: "Zurück zum Angebot" }} /><QuoteEditor {...d} /></>; }
