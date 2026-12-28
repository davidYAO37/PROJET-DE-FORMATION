import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    // CSP de base : 'unsafe-inline' reste requis par l'hydratation Next et les
    // impressions HTML existantes ; il bloque déjà les scripts externes et
    // data:. À resserrer (nonces) quand les dangerouslySetInnerHTML seront
    // assainis.
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  // NEXT_DIST_DIR permet un second serveur dev isolé (démo guide) sans
  // verrouiller .next de l'instance principale.
  distDir: process.env.NEXT_DIST_DIR || ".next",

  output: "standalone",

  poweredByHeader: false,

  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },

  serverExternalPackages: [
    "pdfkit",
    "fontkit",
    "linebreak",
    "unicode-properties",
    "brotli",
  ],
};

export default nextConfig;
