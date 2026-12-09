import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  // Dev only: proxy /api/* to the local stand-in for the Cloudflare Pages Function (npm run dev:api).
  // Production is a static export; on Cloudflare Pages, /functions/api/quotes.js serves /api/quotes.
  ...(process.env.NODE_ENV === "development"
    ? { rewrites: async () => [{ source: "/api/:path*", destination: "http://localhost:8788/api/:path*" }] }
    : {}),
  experimental: {
    // Run the Tailwind loader in worker threads (no loopback TCP needed; works in restricted CI/sandboxes)
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
