import type { NextConfig } from "next";

// When set at build time, the Next.js server proxies the API to the backend so
// the browser only talks to the frontend origin. The auth cookie is then
// first-party, which it must be when frontend and backend live on different
// sites (e.g. two Cloud Run *.run.app URLs).
const backendProxyTarget = process.env.BACKEND_INTERNAL_URL?.replace(/\/$/, "");

const nextConfig: NextConfig = {
  // Self-contained server bundle, copied by the Dockerfile's runner stage.
  output: "standalone",
  experimental: {
    // Proxied API calls: guideline generation can take up to 2 minutes
    // (default 30s) and applicant spreadsheets up to 50 MB (default 10 MB).
    proxyTimeout: 300_000,
    proxyClientMaxBodySize: "50mb",
  },
  async rewrites() {
    if (!backendProxyTarget) return [];
    return [
      {
        source: "/api/v1/:path*",
        destination: `${backendProxyTarget}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
