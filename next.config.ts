import type { NextConfig } from "next";

// GitHub Pages serves the site under /<repo>. The deploy workflow sets PAGES_BASE_PATH=/finalsplan;
// locally it's empty so `npm run dev` stays at http://localhost:3000/.
const basePath = process.env.PAGES_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  // Static export: plain HTML/JS in out/, no server. Everything runs in the browser (localStorage).
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  // Not supported with static exports.
  cacheComponents: false,
  partialPrefetching: false,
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
