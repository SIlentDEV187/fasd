import Link from "next/link";
export default function Page() { return <div className="max-w-md py-12"><h1 className="text-xl font-semibold">Kein Zugriff</h1><p className="mt-2 text-muted">Ihre Rolle enthält diesen Bereich nicht. Wenn Sie ihn benötigen, wenden Sie sich an die Administration.</p><Link href="/" className="mt-4 inline-block text-accent-text underline">Zur Startseite</Link></div>; }
