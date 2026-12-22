"use client";
import { Button } from "@/components/ui";
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) { return <div className="mx-auto max-w-md py-20"><h1 className="text-xl font-semibold">Diese Seite konnte nicht geladen werden</h1><p className="mt-2 text-muted">Laden Sie die Seite erneut. Bleibt der Fehler bestehen, nennen Sie der Administration die Kennung {error.digest ?? "unbekannt"}.</p><Button className="mt-4" variant="primary" onClick={reset}>Erneut laden</Button></div>; }
