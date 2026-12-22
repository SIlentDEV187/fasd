import type { NextConfig } from "next";
const config: NextConfig = {
  ...(process.env.BUILD_STANDALONE ? { output: "standalone" as const } : {}), ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}), poweredByHeader: false, serverExternalPackages: ["pdfkit", "pg", "nodemailer"],
  outputFileTracingIncludes: { "/**": ["./node_modules/@fontsource/ibm-plex-sans/files/*latin-*00-normal.woff", "./node_modules/pdfkit/js/data/**"] },
  headers: async () => [{ source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "X-Frame-Options", value: "SAMEORIGIN" }, { key: "Permissions-Policy", value: "camera=(self), geolocation=(), microphone=()" }, { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] }],
};
export default config;
