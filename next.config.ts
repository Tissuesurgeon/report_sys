import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  // Separate build folder lets the e2e server run next to `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["exceljs"],
};
export default nextConfig;
