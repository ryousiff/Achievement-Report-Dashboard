import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // The page that approves connecting Claude must never be shown inside another site's frame.
  headers: async () => [{ source: "/oauth/authorize", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }, { key: "X-Frame-Options", value: "DENY" }] }],
};

export default nextConfig;
