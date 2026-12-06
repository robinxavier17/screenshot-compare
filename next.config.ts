import type { NextConfig } from "next";

// Set NEXT_PUBLIC_BASE_PATH=/repo-name when deploying to GitHub Pages.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  // Everything runs in the browser, so the app ships as static files.
  // (Cache Components and Partial Prefetching are not supported with static export.)
  output: "export",
  basePath,
  images: { unoptimized: true },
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
