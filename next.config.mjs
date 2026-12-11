/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.FREELIMEIRA_QA_BUILD === "1"
    ? ".next-qa"
    : process.env.FREELIMEIRA_RELEASE_BUILD === "1"
      ? ".next-release"
      : ".next",
  output: "standalone",
  outputFileTracingExcludes: {
    "/*": ["./.env*", "./client_secret_*.json"],
    "next-server": ["./.env*", "./client_secret_*.json"],
  },
};

export default nextConfig;
