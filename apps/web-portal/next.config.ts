import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@ed-blockchain/shared-types",
    "@ed-blockchain/config",
    "@ed-blockchain/contracts",
    "@ed-blockchain/storage-crypto",
    "@ed-blockchain/ssi-core"
  ],
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
      ".mjs": [".mts", ".mjs"]
    };
    return config;
  }
};

export default nextConfig;
