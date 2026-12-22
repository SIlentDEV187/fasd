import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Providers } from "@/components/providers";
export const metadata: Metadata = { title: { default: "Betriebszentrale", template: "%s – Betriebszentrale" }, description: "CRM und ERP für Gebäudereinigung, Wäscherei und Entrümpelung", manifest: "/manifest.webmanifest", robots: { index: false, follow: false }, appleWebApp: { capable: true, title: "Betriebszentrale", statusBarStyle: "default" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#10243f" };
export default async function RootLayout({ children }: { children: React.ReactNode }) { const dark = (await cookies()).get("bz_design")?.value === "dark"; return <html lang="de" className={dark ? "dark" : undefined}><body><Providers>{children}</Providers></body></html>; }
