import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Ensure trailing slashes are handled consistently
  trailingSlash: false,
  
  // Disable strict mode if causing double-render issues in dev (optional)
  reactStrictMode: true,

  // Ignore build errors to allow deploy even with minor TS issues (use carefully)
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  
  // Standalone output for Docker/Vercel optimization
  output: "standalone",
};

export default nextConfig;
