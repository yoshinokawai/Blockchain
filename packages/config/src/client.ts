import { z } from "zod";

const optionalHexAddress = z
  .string()
  .regex(/^0x[a-fA-F0-9]{40}$/)
  .optional()
  .or(z.literal("").transform(() => undefined));

/**
 * Client-safe configuration schema.
 * ONLY `NEXT_PUBLIC_*` values are permitted here.
 */
export const clientEnvSchema = z.object({
  NEXT_PUBLIC_CHAIN_ID: z.coerce.number().int().refine(
    (id) => id === 31337 || id === 80002,
    "NEXT_PUBLIC_CHAIN_ID must be 31337 (Anvil) or 80002 (Polygon Amoy)"
  ).default(31337),
  NEXT_PUBLIC_RPC_URL: z.string().url().default("http://127.0.0.1:8545"),
  NEXT_PUBLIC_FALLBACK_RPC_URL: z
    .string()
    .url()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  NEXT_PUBLIC_PINNING_SERVICE_URL: z.string().url().default("http://localhost:4000"),
  NEXT_PUBLIC_IPFS_GATEWAY_URL: z.string().url().default("https://gateway.pinata.cloud/ipfs"),
  NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS: optionalHexAddress,
  NEXT_PUBLIC_CREDENTIAL_CONTRACT_ADDRESS: optionalHexAddress,
  NEXT_PUBLIC_DID_REGISTRY_ADDRESS: optionalHexAddress,
  NEXT_PUBLIC_ACCOUNT_FACTORY_ADDRESS: optionalHexAddress
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;

export function parseClientEnv(env: Record<string, string | undefined>): ClientEnv {
  return clientEnvSchema.parse(env);
}
