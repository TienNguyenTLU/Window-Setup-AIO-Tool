import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  distDir: "out",
  images: {
    unoptimized: true,
  },
  // Ensure trailing slash for consistent static page generation
  trailingSlash: true,
};

export default nextConfig;
