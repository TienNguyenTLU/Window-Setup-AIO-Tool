import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  distDir: "out",
  images: {
    unoptimized: true,
  },
  // Ensure trailing slash for consistent static page generation
  trailingSlash: true,
  assetPrefix:
    process.env.NODE_ENV === "development"
      ? `http://${process.env.TAURI_DEV_HOST || "localhost"}:3000`
      : undefined,
};

export default nextConfig;
