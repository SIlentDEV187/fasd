import { NextResponse, type NextRequest } from "next/server";
/** Setzt die Content-Security-Policy mit Nonce. Keine Sicherheitsentscheidung – Anmeldung und Rechte prüft die Datenzugriffsschicht. */
export function proxy(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID()); const dev = process.env.NODE_ENV !== "production";
  const csp = ["default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:", "font-src 'self'", "media-src 'self' blob:", `connect-src 'self'${dev ? " ws:" : ""}`, "worker-src 'self'", "frame-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'"].join("; ");
  const h = new Headers(req.headers); h.set("x-nonce", nonce); h.set("content-security-policy", csp); h.set("x-pathname", req.nextUrl.pathname);
  const res = NextResponse.next({ request: { headers: h } }); res.headers.set("content-security-policy", csp); return res;
}
export const config = { matcher: [{ source: "/((?!api|_next/static|_next/image|favicon|icon|manifest|sw.js|.*\\.(?:png|svg|ico|woff2?)$).*)", missing: [{ type: "header", key: "next-router-prefetch" }] }] };
