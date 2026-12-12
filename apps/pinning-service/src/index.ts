import Fastify from "fastify";
import cors from "@fastify/cors";
import { parseServerEnv } from "@ed-blockchain/config/server";

/**
 * ED-Blockchain Pinning Service (Zero-Knowledge IPFS Proxy + 24h Access Grant).
 * Security invariant: This server NEVER receives or stores AES-256 PDF keys.
 */
async function start(): Promise<void> {
  const env = parseServerEnv(process.env);
  const app = Fastify({ logger: true });

  await app.register(cors, {
    origin: env.PINNING_SERVICE_CORS_ORIGIN
  });

  app.get("/health", async () => ({
    status: "ok",
    service: "pinning-service",
    chainId: env.NEXT_PUBLIC_CHAIN_ID
  }));

  await app.listen({ port: env.PINNING_SERVICE_PORT, host: "0.0.0.0" });
}

start().catch((err) => {
  console.error("Failed to start pinning-service:", err);
  process.exit(1);
});
