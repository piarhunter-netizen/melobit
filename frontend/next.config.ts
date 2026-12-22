import type { NextConfig } from "next";

const isStaticExport = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: isStaticExport ? "export" : "standalone",
  trailingSlash: isStaticExport,
  basePath: isStaticExport ? basePath : "",
  assetPrefix: isStaticExport ? basePath : "",
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
