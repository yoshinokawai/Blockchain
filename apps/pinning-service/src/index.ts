import { resolve } from "node:path";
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
import { DirectoryManager } from "./directory.js";
import { createAnvilDirectoryAdapter } from "./onchain-adapter.js";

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

  const localDataDir = process.env.LOCAL_DATA_DIR || resolve(process.cwd(), "../../.local-data");
  const ipfsPersistPath = env.PINATA_JWT ? undefined : resolve(localDataDir, "ipfs-store.json");
  const directoryPersistPath = resolve(localDataDir, "directory-store.json");

  const publicClient = createPublicClient({ transport: transports });
  const pinStore = new IpfsPinStore(
    env.PINATA_JWT,
    env.NEXT_PUBLIC_IPFS_GATEWAY_URL,
    ipfsPersistPath
  );
  const grantManager = new AccessGrantManager(env.ACCESS_GRANT_MAX_TTL_SECONDS);

  const issuerRegistryAddress = env.NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS as HexAddress | undefined;
  const credentialContractAddress = env.NEXT_PUBLIC_CREDENTIAL_CONTRACT_ADDRESS as
    | HexAddress
    | undefined;
  const accountFactoryAddress = env.NEXT_PUBLIC_ACCOUNT_FACTORY_ADDRESS as HexAddress | undefined;

  const directoryAdapter =
    issuerRegistryAddress && credentialContractAddress
      ? createAnvilDirectoryAdapter({
          chainId: env.NEXT_PUBLIC_CHAIN_ID,
          rpcUrl: env.NEXT_PUBLIC_RPC_URL,
          publicClient,
          pinStore,
          issuerRegistryAddress,
          credentialContractAddress,
          accountFactoryAddress
        })
      : undefined;

  const directoryManager = new DirectoryManager(
    env.NEXT_PUBLIC_CHAIN_ID,
    directoryAdapter,
    directoryPersistPath
  );

  async function assertAuthorizedIssuer(
    headers: Record<string, string | string[] | undefined>
  ): Promise<HexAddress> {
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

    if (issuerRegistryAddress) {
      const isActive = await publicClient.readContract({
        address: issuerRegistryAddress,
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
      const verifyOwner = credentialContractAddress
        ? async (tokenId: bigint, holder: HexAddress) => {
            const owner = await publicClient.readContract({
              address: credentialContractAddress,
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

  // =========================================================================
  // Multi-University Directory, Local Issuance & Wallet Recovery Endpoints
  // Security invariant: NEVER receives or stores AES-256 PDF keys.
  // =========================================================================

  app.get("/directory/institutions", async () => ({
    institutions: directoryManager.listInstitutions(),
    nextStudentId: directoryManager.getNextSuggestedStudentId()
  }));

  app.post<{ Body: { name: string; signatureCode: string } }>(
    "/directory/institutions",
    async (request, reply) => {
      try {
        const created = await directoryManager.addInstitution({
          name: request.body?.name ?? "",
          signatureCode: request.body?.signatureCode ?? ""
        });
        return reply.code(201).send(created);
      } catch (err) {
        return reply.code(400).send({
          error: err instanceof Error ? err.message : "Không thể thêm trường đại học"
        });
      }
    }
  );

  app.get<{ Querystring: { institutionId?: string; q?: string; includeRevoked?: string } }>(
    "/directory/students",
    async (request) => ({
      students: directoryManager.listStudents({
        institutionId: request.query.institutionId,
        query: request.query.q,
        includeRevoked: request.query.includeRevoked === "true"
      })
    })
  );

  app.post<{
    Body: {
      institutionId: string;
      confirmSignatureCode: string;
      studentId?: string;
      fullName: string;
      degreeTitle?: string;
      major: string;
      graduationYear: number;
      encryptedPdfCid?: string;
    };
  }>("/directory/issue", async (request, reply) => {
    try {
      const student = await directoryManager.issueStudentCredential({
        institutionId: request.body?.institutionId ?? "",
        confirmSignatureCode: request.body?.confirmSignatureCode ?? "",
        studentId: request.body?.studentId,
        fullName: request.body?.fullName ?? "",
        degreeTitle: request.body?.degreeTitle,
        major: request.body?.major ?? "",
        graduationYear: Number(request.body?.graduationYear || 2026),
        encryptedPdfCid: request.body?.encryptedPdfCid
      });
      return reply.code(201).send(student);
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : "Không thể phát hành bằng cấp"
      });
    }
  });

  app.post<{ Params: { tokenId: string } }>(
    "/directory/students/:tokenId/qr",
    async (request, reply) => {
      try {
        const result = await directoryManager.createStudentQr(request.params.tokenId);
        return reply.code(200).send(result);
      } catch (err) {
        return reply.code(404).send({
          error: err instanceof Error ? err.message : "Không thể tạo mã QR cho sinh viên"
        });
      }
    }
  );

  app.post<{
    Params: { tokenId: string };
    Body: { confirmSignatureCode: string; reason?: string };
  }>("/directory/students/:tokenId/revoke", async (request, reply) => {
    try {
      const result = await directoryManager.revokeStudentCredential({
        tokenId: request.params.tokenId,
        confirmSignatureCode: request.body?.confirmSignatureCode ?? "",
        reason: request.body?.reason
      });
      return reply.code(200).send(result);
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : "Không thể thu hồi bằng cấp"
      });
    }
  });

  app.post<{
    Params: { tokenId: string };
    Body: { confirmSignatureCode: string; reason?: string };
  }>("/directory/students/:tokenId/reissue", async (request, reply) => {
    try {
      const result = await directoryManager.reissueStudentCredential({
        tokenId: request.params.tokenId,
        confirmSignatureCode: request.body?.confirmSignatureCode ?? "",
        reason: request.body?.reason
      });
      return reply.code(200).send(result);
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : "Không thể cấp lại bằng cấp"
      });
    }
  });

  app.post<{ Params: { tokenId: string } }>(
    "/directory/students/:tokenId/enable-smart-account",
    async (request, reply) => {
      try {
        const result = await directoryManager.enableSmartAccountForStudent({
          tokenId: request.params.tokenId
        });
        return reply.code(200).send(result);
      } catch (err) {
        return reply.code(400).send({
          error: err instanceof Error ? err.message : "Không thể nâng cấp lên Smart Account ERC-4337"
        });
      }
    }
  );

  app.post<{ Params: { tokenId: string } }>(
    "/directory/students/:tokenId/social-recovery",
    async (request, reply) => {
      try {
        const result = await directoryManager.executeSocialRecoveryForStudent({
          tokenId: request.params.tokenId
        });
        return reply.code(200).send(result);
      } catch (err) {
        return reply.code(400).send({
          error: err instanceof Error ? err.message : "Không thể thực hiện Social Recovery"
        });
      }
    }
  );

  await app.listen({ port: env.PINNING_SERVICE_PORT, host: "0.0.0.0" });
}

start().catch((err) => {
  console.error("Failed to start pinning-service:", err);
  process.exit(1);
});
