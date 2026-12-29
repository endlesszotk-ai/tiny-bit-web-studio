import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/", has: [{ type: "query", key: "view", value: "list" }], destination: "/list" },
        { source: "/", has: [{ type: "query", key: "view", value: "resume" }], destination: "/list" },
      ],
    };
  },
  // The town test page became the home page (redesign, Owner 2026-12-17).
  async redirects() {
    return [
      { source: "/lab/town", destination: "/", permanent: false },
      { source: "/list", destination: "/?view=list", permanent: false },
    ];
  },
};
export default nextConfig;
