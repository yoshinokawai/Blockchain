import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@ed-blockchain/shared-types",
    "@ed-blockchain/config",
    "@ed-blockchain/contracts",
    "@ed-blockchain/storage-crypto",
    "@ed-blockchain/ssi-core"
  ]
};

export default nextConfig;
