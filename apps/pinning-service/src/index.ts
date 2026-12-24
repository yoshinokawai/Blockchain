import Fastify from "fastify";
import cors from "@fastify/cors";
import { createPublicClient, fallback, http, verifyMessage } from "viem";
import { parseServerEnv } from "@ed-blockchain/config/server";
import { ACADEMIC_CREDENTIAL_ABI, ISSUER_REGISTRY_ABI } from "@ed-blockchain/contracts/exports";
import type {
  EncryptedPdfEnvelope,
  HexAddress,
  PublicCredentialMetadata,
  SignedAccessGrant
} from "@ed-blockchain/shared-types";
import { IpfsPinStore } from "./pin-store.js";
import { AccessGrantManager } from "./grants.js";

const MAX_ENCRYPTED_PDF_BYTES = 5 * 1024 * 1024; // 5 MB cap to protect Pinata free-tier quota
const ISSUER_AUTH_MAX_AGE_SECONDS = 300; // 5 minutes replay window

/**
 * ED-Blockchain Pinning Service (Zero-Knowledge IPFS Proxy + 24h Access Grant).
 * Security invariant: This server NEVER receives or stores AES-256 PDF keys.
 */
async function start(): Promise<void> {
  const env = parseServerEnv(process.env);
  const app = Fastify({
    logger: true,
    bodyLimit: MAX_ENCRYPTED_PDF_BYTES
  });

  await app.register(cors, {
    origin: env.PINNING_SERVICE_CORS_ORIGIN
  });

  const transports = env.NEXT_PUBLIC_FALLBACK_RPC_URL
    ? fallback([http(env.NEXT_PUBLIC_RPC_URL), http(env.NEXT_PUBLIC_FALLBACK_RPC_URL)])
    : http(env.NEXT_PUBLIC_RPC_URL);

  const publicClient = createPublicClient({ transport: transports });
  const pinStore = new IpfsPinStore(env.PINATA_JWT, env.NEXT_PUBLIC_IPFS_GATEWAY_URL);
  const grantManager = new AccessGrantManager(env.ACCESS_GRANT_MAX_TTL_SECONDS);

  async function assertAuthorizedIssuer(headers: Record<string, string | string[] | undefined>): Promise<HexAddress> {
    const issuerAddress = headers["x-issuer-address"] as HexAddress | undefined;
    const signature = headers["x-issuer-signature"] as `0x${string}` | undefined;
    const timestampRaw = headers["x-issuer-timestamp"] as string | undefined;

    if (!issuerAddress || !signature || !timestampRaw) {
      throw new Error("Missing issuer authentication headers");
    }

    const timestamp = Number(timestampRaw);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(timestamp) || Math.abs(nowSec - timestamp) > ISSUER_AUTH_MAX_AGE_SECONDS) {
      throw new Error("Issuer authentication timestamp expired");
    }

    const validSig = await verifyMessage({
      address: issuerAddress,
      message: `ED-Blockchain Pinning Auth:${issuerAddress.toLowerCase()}:${timestamp}`,
      signature
    });
    if (!validSig) {
      throw new Error("Invalid issuer signature");
    }

    if (env.NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS) {
      const isActive = await publicClient.readContract({
        address: env.NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS as HexAddress,
        abi: ISSUER_REGISTRY_ABI,
        functionName: "isActiveIssuer",
        args: [issuerAddress]
      });
      if (!isActive) {
        throw new Error("Issuer address is not active in IssuerRegistry");
      }
    }

    return issuerAddress;
  }

  app.get("/health", async () => ({
    status: "ok",
    service: "pinning-service",
    chainId: env.NEXT_PUBLIC_CHAIN_ID,
    storageMode: env.PINATA_JWT ? "pinata" : "local-dev-memory"
  }));

  app.post<{ Body: PublicCredentialMetadata }>("/pin/metadata", async (request, reply) => {
    try {
      await assertAuthorizedIssuer(request.headers);
      const result = await pinStore.pinJson(
        request.body,
        `ed-metadata-${request.body.studentFullName}-${Date.now()}`
      );
      return reply.code(201).send(result);
    } catch (err) {
      return reply.code(401).send({ error: err instanceof Error ? err.message : "Unauthorized" });
    }
  });

  app.post<{ Body: { jwt: string } }>("/pin/vc", async (request, reply) => {
    try {
      await assertAuthorizedIssuer(request.headers);
      if (!request.body?.jwt || typeof request.body.jwt !== "string") {
        return reply.code(400).send({ error: "Missing JWT-VC string" });
      }
      const result = await pinStore.pinJson(request.body, `ed-vc-${Date.now()}`);
      return reply.code(201).send(result);
    } catch (err) {
      return reply.code(401).send({ error: err instanceof Error ? err.message : "Unauthorized" });
    }
  });

  // Local-dev-memory gateway for public metadata & JWT-VC (never serves encrypted PDFs directly)
  app.get<{ Params: { cid: string } }>("/ipfs/:cid", async (request, reply) => {
    if (env.PINATA_JWT) {
      return reply.code(404).send({ error: "Use public IPFS gateway in Pinata mode" });
    }
    try {
      const data = await pinStore.fetchJson(request.params.cid);
      if (
        typeof data === "object" &&
        data !== null &&
        "algorithm" in data &&
        (data as { algorithm?: unknown }).algorithm === "AES-256-GCM"
      ) {
        return reply.code(403).send({ error: "Encrypted PDF requires an active 24h Access Grant" });
      }
      return reply.code(200).send(data);
    } catch (err) {
      return reply.code(404).send({ error: err instanceof Error ? err.message : "CID not found" });
    }
  });

  app.post<{ Body: EncryptedPdfEnvelope }>("/pin/encrypted-pdf", async (request, reply) => {
    try {
      await assertAuthorizedIssuer(request.headers);
      if (request.body.algorithm !== "AES-256-GCM") {
        return reply.code(400).send({ error: "Only AES-256-GCM envelopes are accepted" });
      }
      const result = await pinStore.pinJson(
        request.body,
        `ed-pdf-${request.body.originalFileName}-${Date.now()}`
      );
      return reply.code(201).send(result);
    } catch (err) {
      return reply.code(401).send({ error: err instanceof Error ? err.message : "Unauthorized" });
    }
  });

  app.post<{ Body: SignedAccessGrant }>("/grants", async (request, reply) => {
    try {
      const verifyOwner = env.NEXT_PUBLIC_CREDENTIAL_CONTRACT_ADDRESS
        ? async (tokenId: bigint, holder: HexAddress) => {
            const owner = await publicClient.readContract({
              address: env.NEXT_PUBLIC_CREDENTIAL_CONTRACT_ADDRESS as HexAddress,
              abi: ACADEMIC_CREDENTIAL_ABI,
              functionName: "ownerOf",
              args: [tokenId]
            });
            return owner.toLowerCase() === holder.toLowerCase();
          }
        : undefined;

      const grant = await grantManager.createGrant(request.body, verifyOwner);
      return reply.code(201).send(grant);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : "Invalid grant" });
    }
  });

  app.get<{ Params: { grantId: string } }>("/grants/:grantId/file", async (request, reply) => {
    try {
      const activeGrant = grantManager.getActiveGrant(request.params.grantId);
      const envelope = await pinStore.fetchJson(activeGrant.payload.encryptedPdfCid);
      return reply.code(200).send(envelope);
    } catch (err) {
      return reply.code(403).send({ error: err instanceof Error ? err.message : "Access denied" });
    }
  });

  await app.listen({ port: env.PINNING_SERVICE_PORT, host: "0.0.0.0" });
}

start().catch((err) => {
  console.error("Failed to start pinning-service:", err);
  process.exit(1);
});
