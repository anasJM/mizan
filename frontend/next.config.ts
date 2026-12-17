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
