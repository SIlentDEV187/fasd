import Link from "next/link";
export default function NotFound() { return <div className="mx-auto max-w-md px-4 py-24"><h1 className="text-xl font-semibold">Seite nicht gefunden</h1><p className="mt-2 text-muted">Der Datensatz existiert nicht oder liegt außerhalb Ihrer Berechtigung.</p><Link href="/" className="mt-4 inline-block text-accent-text underline">Zum Dashboard</Link></div>; }
