import { resolve } from "node:path";
import Fastify from "fastify";
import cors from "@fastify/cors";
import {
  createPublicClient,
  createWalletClient,
  decodeEventLog,
  fallback,
  http,
  parseEther,
  verifyMessage
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry } from "viem/chains";
import { parseServerEnv } from "@ed-blockchain/config/server";
import {
  ACADEMIC_CREDENTIAL_ABI,
  ISSUER_REGISTRY_ABI,
  SOCIAL_RECOVERY_ACCOUNT_ABI,
  SOCIAL_RECOVERY_FACTORY_ABI
} from "@ed-blockchain/contracts/exports";
import {
  W3C_VC_CONTEXT_V1,
  createCompactQrPresentation,
  issueJwtVc
} from "@ed-blockchain/ssi-core";
import type {
  AcademicCredentialVC,
  EncryptedPdfEnvelope,
  HexAddress,
  PublicCredentialMetadata,
  SignedAccessGrant
} from "@ed-blockchain/shared-types";
import { IpfsPinStore } from "./pin-store.js";
import { AccessGrantManager } from "./grants.js";
import { DirectoryManager, type DirectoryOnChainAdapter } from "./directory.js";

const MAX_ENCRYPTED_PDF_BYTES = 5 * 1024 * 1024; // 5 MB cap to protect Pinata free-tier quota
const ISSUER_AUTH_MAX_AGE_SECONDS = 300; // 5 minutes replay window
const ANVIL_ADMIN_PRIVATE_KEY =
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" as const;
// Standard ERC-4337 v0.7 EntryPoint address (used as immutable entryPoint parameter on Anvil)
const ERC4337_ENTRYPOINT_V07 = "0x0000000071727De22E5E9d8BAf0edAc6f37da032" as HexAddress;

const CREDENTIAL_ISSUED_EVENT_ABI = [
  {
    type: "event",
    name: "CredentialIssued",
    inputs: [
      { indexed: true, name: "tokenId", type: "uint256" },
      { indexed: true, name: "recipient", type: "address" },
      { indexed: true, name: "issuer", type: "address" },
      { indexed: false, name: "vcHash", type: "bytes32" },
      { indexed: false, name: "vcCid", type: "string" },
      { indexed: false, name: "metadataCid", type: "string" }
    ]
  }
] as const;

const RECOVERY_INITIATED_EVENT_ABI = [
  {
    type: "event",
    name: "RecoveryInitiated",
    inputs: [
      { indexed: true, name: "recoveryId", type: "uint256" },
      { indexed: true, name: "initiator", type: "address" },
      { indexed: true, name: "proposedOwner", type: "address" }
    ]
  }
] as const;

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

  async function buildAndPinSignedVc(params: {
    readonly institution: {
      readonly privateKey: `0x${string}`;
      readonly did: `did:ethr:${string}` | `did:key:${string}`;
      readonly name: string;
      readonly signatureCode: string;
    };
    readonly studentId: string;
    readonly fullName: string;
    readonly degreeTitle: string;
    readonly major: string;
    readonly graduationYear: number;
    readonly holderDid: `did:ethr:${string}` | `did:key:${string}`;
    readonly encryptedPdfCid: string;
    readonly contractAddress: HexAddress;
  }) {
    const issuerAccount = privateKeyToAccount(params.institution.privateKey);
    const issuedAtIso = new Date().toISOString();
    const metadata: PublicCredentialMetadata = {
      schemaVersion: "1.0.0",
      studentId: params.studentId,
      studentFullName: params.fullName,
      degreeTitle: params.degreeTitle,
      major: params.major,
      graduationYear: params.graduationYear,
      institutionName: params.institution.name,
      issuerDid: params.institution.did,
      issuedAt: issuedAtIso,
      encryptedPdfCid: params.encryptedPdfCid
    };

    const pinnedMeta = await pinStore.pinJson(
      metadata,
      `ed-metadata-${params.studentId}-${Date.now()}`
    );

    const vc: AcademicCredentialVC = {
      "@context": [W3C_VC_CONTEXT_V1],
      id: `urn:uuid:ed-${params.institution.signatureCode}-${params.studentId}-${Date.now()}`,
      type: ["VerifiableCredential", "AcademicCredential"],
      issuer: {
        id: params.institution.did,
        name: params.institution.name,
        signatureCode: params.institution.signatureCode
      },
      issuanceDate: issuedAtIso,
      credentialSubject: {
        id: params.holderDid,
        studentId: params.studentId,
        fullName: params.fullName,
        degreeTitle: params.degreeTitle,
        major: params.major,
        graduationYear: params.graduationYear,
        publicMetadataCid: pinnedMeta.cid,
        encryptedPdfCid: params.encryptedPdfCid
      },
      onChainRef: {
        chainId: env.NEXT_PUBLIC_CHAIN_ID,
        contractAddress: params.contractAddress,
        tokenId: "pending",
        vcHash: "0x0000000000000000000000000000000000000000000000000000000000000000"
      }
    };

    const { jwt, vcHash } = await issueJwtVc(vc, (msg) =>
      issuerAccount.signMessage({ message: msg })
    );
    const pinnedVc = await pinStore.pinJson({ jwt }, `ed-vc-${params.studentId}-${Date.now()}`);
    return { vcHash, vcCid: pinnedVc.cid, metadataCid: pinnedMeta.cid };
  }

  function extractIssuedTokenId(
    logs: readonly { address: string; data: `0x${string}`; topics: readonly `0x${string}`[] }[],
    contractAddress: HexAddress
  ): string {
    for (const log of logs) {
      if (log.address.toLowerCase() !== contractAddress.toLowerCase()) continue;
      try {
        const decoded = decodeEventLog({
          abi: CREDENTIAL_ISSUED_EVENT_ABI,
          data: log.data,
          topics: log.topics as [`0x${string}`, ...`0x${string}`[]]
        });
        if (decoded.eventName === "CredentialIssued") {
          return decoded.args.tokenId.toString();
        }
      } catch {
        // Ignore unrelated ERC721A Transfer/Locked/Revoked logs
      }
    }
    throw new Error("Could not extract tokenId from CredentialIssued event");
  }

  const directoryAdapter: DirectoryOnChainAdapter | undefined =
    issuerRegistryAddress && credentialContractAddress
      ? {
          chainId: env.NEXT_PUBLIC_CHAIN_ID,
          credentialContractAddress,
          async registerUniversityOnChain(uni) {
            const adminAccount = privateKeyToAccount(ANVIL_ADMIN_PRIVATE_KEY);
            const adminWallet = createWalletClient({
              account: adminAccount,
              chain: foundry,
              transport: http(env.NEXT_PUBLIC_RPC_URL)
            });

            // Fund newly generated local university wallet with 1 test ETH on Anvil
            const fundTx = await adminWallet.sendTransaction({
              to: uni.issuerAddress,
              value: parseEther("1")
            });
            await publicClient.waitForTransactionReceipt({ hash: fundTx });

            // Register on IssuerRegistry with unique anti-forgery signature code
            const regTx = await adminWallet.writeContract({
              address: issuerRegistryAddress,
              abi: ISSUER_REGISTRY_ABI,
              functionName: "registerIssuerWithCode",
              args: [uni.issuerAddress, uni.did, uni.name, uni.signatureCode]
            });
            await publicClient.waitForTransactionReceipt({ hash: regTx });

            // Grant ISSUER_ROLE and REVOKER_ROLE on AcademicCredential
            const [issuerRole, revokerRole] = await Promise.all([
              publicClient.readContract({
                address: credentialContractAddress,
                abi: ACADEMIC_CREDENTIAL_ABI,
                functionName: "ISSUER_ROLE"
              }),
              publicClient.readContract({
                address: credentialContractAddress,
                abi: ACADEMIC_CREDENTIAL_ABI,
                functionName: "REVOKER_ROLE"
              })
            ]);
            const roleTx1 = await adminWallet.writeContract({
              address: credentialContractAddress,
              abi: ACADEMIC_CREDENTIAL_ABI,
              functionName: "grantRole",
              args: [issuerRole, uni.issuerAddress]
            });
            await publicClient.waitForTransactionReceipt({ hash: roleTx1 });

            const roleTx2 = await adminWallet.writeContract({
              address: credentialContractAddress,
              abi: ACADEMIC_CREDENTIAL_ABI,
              functionName: "grantRole",
              args: [revokerRole, uni.issuerAddress]
            });
            await publicClient.waitForTransactionReceipt({ hash: roleTx2 });
          },

          async issueCredentialOnChain(params) {
            const issuerAccount = privateKeyToAccount(params.institution.privateKey);
            const issuerWallet = createWalletClient({
              account: issuerAccount,
              chain: foundry,
              transport: http(env.NEXT_PUBLIC_RPC_URL)
            });

            const { vcHash, vcCid, metadataCid } = await buildAndPinSignedVc({
              institution: params.institution,
              studentId: params.studentId,
              fullName: params.fullName,
              degreeTitle: params.degreeTitle,
              major: params.major,
              graduationYear: params.graduationYear,
              holderDid: params.holderDid,
              encryptedPdfCid: params.encryptedPdfCid,
              contractAddress: credentialContractAddress
            });

            const txHash = await issuerWallet.writeContract({
              address: credentialContractAddress,
              abi: ACADEMIC_CREDENTIAL_ABI,
              functionName: "mintSingle",
              args: [params.holderAddress, vcHash, vcCid, metadataCid]
            });
            const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
            const tokenId = extractIssuedTokenId(receipt.logs, credentialContractAddress);

            return { tokenId, vcCid, metadataCid, txHash };
          },

          async revokeCredentialOnChain(params) {
            const issuerAccount = privateKeyToAccount(params.institution.privateKey);
            const issuerWallet = createWalletClient({
              account: issuerAccount,
              chain: foundry,
              transport: http(env.NEXT_PUBLIC_RPC_URL)
            });
            const txHash = await issuerWallet.writeContract({
              address: credentialContractAddress,
              abi: ACADEMIC_CREDENTIAL_ABI,
              functionName: "revoke",
              args: [BigInt(params.tokenId), params.reasonHash]
            });
            await publicClient.waitForTransactionReceipt({ hash: txHash });
            return { txHash };
          },

          async reissueCredentialOnChain(params) {
            const issuerAccount = privateKeyToAccount(params.institution.privateKey);
            const issuerWallet = createWalletClient({
              account: issuerAccount,
              chain: foundry,
              transport: http(env.NEXT_PUBLIC_RPC_URL)
            });

            const { vcHash, vcCid, metadataCid } = await buildAndPinSignedVc({
              institution: params.institution,
              studentId: params.student.studentId,
              fullName: params.student.fullName,
              degreeTitle: params.student.degreeTitle,
              major: params.student.major,
              graduationYear: params.student.graduationYear,
              holderDid: params.newHolderDid,
              encryptedPdfCid: `bafklocalpdf${params.student.studentId}${params.institution.id}`,
              contractAddress: credentialContractAddress
            });

            const txHash = await issuerWallet.writeContract({
              address: credentialContractAddress,
              abi: ACADEMIC_CREDENTIAL_ABI,
              functionName: "reissue",
              args: [
                BigInt(params.oldTokenId),
                params.newHolderAddress,
                vcHash,
                vcCid,
                metadataCid,
                params.reasonHash
              ]
            });
            const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
            const newTokenId = extractIssuedTokenId(receipt.logs, credentialContractAddress);
            return { newTokenId, vcCid, metadataCid, txHash };
          },

          async deploySocialRecoveryAccountOnChain(params) {
            if (!accountFactoryAddress) {
              throw new Error(
                "Chưa cấu hình NEXT_PUBLIC_ACCOUNT_FACTORY_ADDRESS (SocialRecoveryAccountFactory)."
              );
            }
            const adminAccount = privateKeyToAccount(ANVIL_ADMIN_PRIVATE_KEY);
            const adminWallet = createWalletClient({
              account: adminAccount,
              chain: foundry,
              transport: http(env.NEXT_PUBLIC_RPC_URL)
            });

            // Fund Guardians #1 and #2 so they can execute real on-chain recovery TXs on Anvil
            for (const guardianAddr of params.guardianAddresses.slice(0, 2)) {
              const fTx = await adminWallet.sendTransaction({
                to: guardianAddr,
                value: parseEther("0.2")
              });
              await publicClient.waitForTransactionReceipt({ hash: fTx });
            }

            const predicted = (await publicClient.readContract({
              address: accountFactoryAddress,
              abi: SOCIAL_RECOVERY_FACTORY_ABI,
              functionName: "getAddress",
              args: [
                params.initialOwner,
                ERC4337_ENTRYPOINT_V07,
                [...params.guardianAddresses],
                BigInt(params.threshold),
                BigInt(params.recoveryDelay),
                params.salt
              ]
            })) as HexAddress;

            const txHash = await adminWallet.writeContract({
              address: accountFactoryAddress,
              abi: SOCIAL_RECOVERY_FACTORY_ABI,
              functionName: "createAccount",
              args: [
                params.initialOwner,
                ERC4337_ENTRYPOINT_V07,
                [...params.guardianAddresses],
                BigInt(params.threshold),
                BigInt(params.recoveryDelay),
                params.salt
              ]
            });
            await publicClient.waitForTransactionReceipt({ hash: txHash });
            return { accountAddress: predicted, txHash };
          },

          async executeSocialRecoveryOnChain(params) {
            const g1 = privateKeyToAccount(params.guardian1PrivateKey);
            const g2 = privateKeyToAccount(params.guardian2PrivateKey);
            const g1Wallet = createWalletClient({
              account: g1,
              chain: foundry,
              transport: http(env.NEXT_PUBLIC_RPC_URL)
            });
            const g2Wallet = createWalletClient({
              account: g2,
              chain: foundry,
              transport: http(env.NEXT_PUBLIC_RPC_URL)
            });

            // 1. Guardian #1 initiates recovery (1/2 approval)
            const initiateTxHash = await g1Wallet.writeContract({
              address: params.accountAddress,
              abi: SOCIAL_RECOVERY_ACCOUNT_ABI,
              functionName: "initiateRecovery",
              args: [params.newOwner]
            });
            const initReceipt = await publicClient.waitForTransactionReceipt({
              hash: initiateTxHash
            });

            let recoveryId = "";
            for (const log of initReceipt.logs) {
              if (log.address.toLowerCase() !== params.accountAddress.toLowerCase()) continue;
              try {
                const decoded = decodeEventLog({
                  abi: RECOVERY_INITIATED_EVENT_ABI,
                  data: log.data,
                  topics: log.topics as [`0x${string}`, ...`0x${string}`[]]
                });
                if (decoded.eventName === "RecoveryInitiated") {
                  recoveryId = decoded.args.recoveryId.toString();
                  break;
                }
              } catch {
                // Ignore RecoveryApproved log
              }
            }
            if (!recoveryId) {
              const nonce = await publicClient.readContract({
                address: params.accountAddress,
                abi: SOCIAL_RECOVERY_ACCOUNT_ABI,
                functionName: "recoveryNonce"
              });
              recoveryId = nonce.toString();
            }

            // 2. Guardian #2 approves recovery (2/3 threshold reached!)
            const approveTxHash = await g2Wallet.writeContract({
              address: params.accountAddress,
              abi: SOCIAL_RECOVERY_ACCOUNT_ABI,
              functionName: "approveRecovery",
              args: [BigInt(recoveryId)]
            });
            await publicClient.waitForTransactionReceipt({ hash: approveTxHash });

            // 3. Execute recovery -> rotates owner on the SAME Smart Account address!
            const executeTxHash = await g1Wallet.writeContract({
              address: params.accountAddress,
              abi: SOCIAL_RECOVERY_ACCOUNT_ABI,
              functionName: "executeRecovery",
              args: [BigInt(recoveryId)]
            });
            await publicClient.waitForTransactionReceipt({ hash: executeTxHash });

            return { recoveryId, initiateTxHash, approveTxHash, executeTxHash };
          },

          async signCompactQr(params) {
            const holderAccount = privateKeyToAccount(params.holderPrivateKey);
            return createCompactQrPresentation(
              {
                chainId: params.chainId,
                contractAddress: params.contractAddress,
                tokenId: params.tokenId,
                holderDid: params.holderDid,
                nonce: `n-${Date.now()}`
              },
              (msg) => holderAccount.signMessage({ message: msg })
            );
          }
        }
      : undefined;

  const directoryManager = new DirectoryManager(
    env.NEXT_PUBLIC_CHAIN_ID,
    directoryAdapter,
    directoryPersistPath
  );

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

  // =========================================================================
  // Multi-University Directory & Local Anvil Issuance Endpoints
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
