import path from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  turbopack: { root: path.resolve(process.cwd(), "..") },
  // STATIC_EXPORT=1 emits plain files in out/ for Amplify manual deployment.
  ...(process.env.STATIC_EXPORT ? { output: "export" as const } : {}),
  experimental: { useTypeScriptCli: false },
};

export default config;
