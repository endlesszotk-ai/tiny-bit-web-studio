import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // The town test page became the home page (redesign, Owner 2026-12-17).
  async redirects() {
    return [{ source: "/lab/town", destination: "/", permanent: false }];
  },
};
export default nextConfig;
