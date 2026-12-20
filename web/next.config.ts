import path from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  turbopack: { root: path.resolve(process.cwd(), "..") },
  experimental: { useTypeScriptCli: false },
};

export default config;
