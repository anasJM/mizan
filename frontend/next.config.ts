import type { NextConfig } from "next";

function getBackendUrl(): string {
  const url = process.env.BACKEND_URL;
  if (url) return url.replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production") {
    throw new Error("BACKEND_URL must be set in production.");
  }
  return "http://localhost:3001";
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // The local /api proxy gives up after 30 s by default; an assistant answer can take longer when
    // the backup model is needed. Same limit as Vercel's rewrite.
    proxyTimeout: 120_000,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Same-origin API: the browser calls /api/*, Next.js forwards it to the backend.
  // This keeps the httpOnly auth cookie first-party (see docs/03-architecture.md).
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${getBackendUrl()}/:path*`,
      },
    ];
  },
};

export default nextConfig;
