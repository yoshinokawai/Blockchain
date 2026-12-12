import { createPublicClient, fallback, http, type PublicClient } from "viem";
import { parseClientEnv, type ClientEnv } from "@ed-blockchain/config/client";

/**
 * Create a browser-safe `viem` public client with primary + fallback RPC transport.
 * Used by `(verifier)` without requiring MetaMask or any wallet extension.
 */
export function createPortalPublicClient(): { env: ClientEnv; publicClient: PublicClient } {
  const env = parseClientEnv({
    NEXT_PUBLIC_CHAIN_ID: process.env.NEXT_PUBLIC_CHAIN_ID,
    NEXT_PUBLIC_RPC_URL: process.env.NEXT_PUBLIC_RPC_URL,
    NEXT_PUBLIC_FALLBACK_RPC_URL: process.env.NEXT_PUBLIC_FALLBACK_RPC_URL,
    NEXT_PUBLIC_PINNING_SERVICE_URL: process.env.NEXT_PUBLIC_PINNING_SERVICE_URL,
    NEXT_PUBLIC_IPFS_GATEWAY_URL: process.env.NEXT_PUBLIC_IPFS_GATEWAY_URL,
    NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS: process.env.NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS,
    NEXT_PUBLIC_CREDENTIAL_CONTRACT_ADDRESS: process.env.NEXT_PUBLIC_CREDENTIAL_CONTRACT_ADDRESS,
    NEXT_PUBLIC_DID_REGISTRY_ADDRESS: process.env.NEXT_PUBLIC_DID_REGISTRY_ADDRESS
  });

  const transport = env.NEXT_PUBLIC_FALLBACK_RPC_URL
    ? fallback([http(env.NEXT_PUBLIC_RPC_URL), http(env.NEXT_PUBLIC_FALLBACK_RPC_URL)])
    : http(env.NEXT_PUBLIC_RPC_URL);

  return {
    env,
    publicClient: createPublicClient({ transport })
  };
}
