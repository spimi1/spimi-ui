import type { NextConfig } from "next";

// STATIC_EXPORT=1 builds the deployable site into .next-export (served by the
// spimi-ui worker), so it never touches a running dev server's .next.
const exporting = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = exporting
  ? { output: "export", distDir: ".next-export", images: { unoptimized: true }, trailingSlash: false }
  : { devIndicators: false }; // keeps the dev badge out of poster screenshots

export default nextConfig;
