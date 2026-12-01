import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Use standalone output for Docker; let Vercel use its native serverless output
  output: process.env.VERCEL ? undefined : "standalone",
};

export default nextConfig;
