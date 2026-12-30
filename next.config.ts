import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cloudflare also answers plain http, where a password could be read on the way.
  redirects: async () => [
    {
      source: "/:path*",
      has: [{ type: "host", value: "mitra.kajalpaliwal.in" }, { type: "header", key: "x-forwarded-proto", value: "http" }],
      destination: "https://mitra.kajalpaliwal.in/:path*",
      permanent: true,
    },
  ],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        // No other site may show Mitra inside its own page, where a click could be tricked out of someone.
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
      ],
    },
  ],
};

export default nextConfig;
