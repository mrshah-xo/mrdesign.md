import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Type errors now fail the build (review finding #6): broken types used
  // to ship silently. `npx tsc --noEmit` is expected to stay clean.
  typescript: {
    ignoreBuildErrors: false,
  },
  reactStrictMode: false,
};

export default nextConfig;
