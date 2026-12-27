import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen shows live database figures, so pages render per request.
  cacheComponents: false,
  outputFileTracingRoot: import.meta.dirname,
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
