import type { NextConfig } from "next";

const noStore = { key: "Cache-Control", value: "no-store" };
const noIndex = { key: "X-Robots-Tag", value: "noindex" };
const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingIncludes: { "/asw": ["./cli/asw"], "/install.sh": ["./cli/asw"] },
  async headers() {
    return [
      ...["/api/agent/:path*", "/api/human/:path*", "/home/:path*"].map((source) => ({ source, headers: [noStore] })),
      ...["/play/:path*", "/join/:path*"].map((source) => ({ source, headers: [noStore, noIndex] })),
    ];
  },
};
export default config;
