import { z } from "zod";
import { clientEnvSchema } from "./client.js";

/**
 * Server-only configuration schema.
 * Import explicitly from `@ed-blockchain/config/server` — NEVER import in browser bundles.
 */
export const serverEnvSchema = clientEnvSchema.extend({
  PINNING_SERVICE_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  PINNING_SERVICE_CORS_ORIGIN: z.string().default("http://localhost:3000"),
  PINATA_JWT: z.string().min(1).optional(),
  ACCESS_GRANT_MAX_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(86400),
  POLYGON_AMOY_RPC_URL: z.string().url().default("https://rpc-amoy.polygon.technology")
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(env: Record<string, string | undefined>): ServerEnv {
  return serverEnvSchema.parse(env);
}
