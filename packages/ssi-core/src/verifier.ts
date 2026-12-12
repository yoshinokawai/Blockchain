import type {
  CompactQrPresentation,
  HexAddress,
  HexBytes32,
  PublicCredentialMetadata,
  RevocationRecord,
  VerificationResult,
  VerificationStepResult
} from "@ed-blockchain/shared-types";
import { ACADEMIC_CREDENTIAL_ABI, ISSUER_REGISTRY_ABI } from "@ed-blockchain/contracts/exports";
import type { PublicClient } from "viem";
import { resolveEthrDidController } from "./did-ethr.js";
import { computeCanonicalVcHash, verifyJwtVcSignature } from "./jwt-vc.js";
import { verifyCompactQrSignature } from "./qr-presentation.js";

export interface OnChainCredentialSnapshot {
  readonly owner: HexAddress;
  readonly vcHash: HexBytes32;
  readonly vcCid: string;
  readonly metadataCid: string;
  readonly issuer: HexAddress;
  readonly issuerActive: boolean;
  readonly revocation: RevocationRecord;
}

export interface VerifierDependencies {
  /**
   * Fetch on-chain credential, issuer registry status, owner, and revocation record.
   * Defaults to calling `publicClient` if `publicClient` + addresses are supplied.
   */
  readonly fetchOnChainSnapshot: (
    contractAddress: HexAddress,
    tokenId: bigint
  ) => Promise<OnChainCredentialSnapshot>;
  readonly resolveIssuerDidAuthorized: (
    issuerDid: `did:ethr:${string}` | `did:key:${string}`,
    issuerAddress: HexAddress
  ) => Promise<boolean>;
  readonly fetchJwtVcByCid: (vcCid: string) => Promise<string>;
  readonly fetchPublicMetadataByCid: (metadataCid: string) => Promise<PublicCredentialMetadata>;
}

/**
 * Helper to create production `VerifierDependencies` backed by `viem` PublicClient
 * (Polygon Amoy / Anvil) + IPFS Gateway.
 */
export function createOnChainVerifierDeps(params: {
  readonly publicClient: PublicClient;
  readonly issuerRegistryAddress: HexAddress;
  readonly didRegistryAddress: HexAddress;
  readonly fetchJwtVcByCid: (vcCid: string) => Promise<string>;
  readonly fetchPublicMetadataByCid: (metadataCid: string) => Promise<PublicCredentialMetadata>;
}): VerifierDependencies {
  const { publicClient, issuerRegistryAddress, didRegistryAddress } = params;

  return {
    async fetchOnChainSnapshot(contractAddress, tokenId) {
      const [owner, cred, rev] = await Promise.all([
        publicClient.readContract({
          address: contractAddress,
          abi: ACADEMIC_CREDENTIAL_ABI,
          functionName: "ownerOf",
          args: [tokenId]
        }),
        publicClient.readContract({
          address: contractAddress,
          abi: ACADEMIC_CREDENTIAL_ABI,
          functionName: "getCredential",
          args: [tokenId]
        }),
        publicClient.readContract({
          address: contractAddress,
          abi: ACADEMIC_CREDENTIAL_ABI,
          functionName: "getRevocation",
          args: [tokenId]
        })
      ]);

      const issuerActive = await publicClient.readContract({
        address: issuerRegistryAddress,
        abi: ISSUER_REGISTRY_ABI,
        functionName: "isActiveIssuer",
        args: [cred.issuer]
      });

      return {
        owner: owner as HexAddress,
        vcHash: cred.vcHash as HexBytes32,
        vcCid: cred.vcCid,
        metadataCid: cred.metadataCid,
        issuer: cred.issuer as HexAddress,
        issuerActive: Boolean(issuerActive),
        revocation: {
          isRevoked: Boolean(rev.isRevoked),
          revokedAt: Number(rev.revokedAt),
          reasonHash: rev.reasonHash as HexBytes32
        }
      };
    },

    async resolveIssuerDidAuthorized(issuerDid, issuerAddress) {
      const resolved = await resolveEthrDidController(
        issuerDid,
        didRegistryAddress,
        publicClient,
        issuerAddress
      );
      return resolved.isAuthorizedSigner;
    },

    fetchJwtVcByCid: params.fetchJwtVcByCid,
    fetchPublicMetadataByCid: params.fetchPublicMetadataByCid
  };
}

/**
 * Mandatory 4-Step Verification Protocol (target < 5 seconds on Polygon Amoy):
 * 1. ISSUER_DID_AND_REGISTRY: Issuer active in IssuerRegistry + did:ethr controller valid
 * 2. VC_VP_SIGNATURES: Valid Issuer signature on JWT-VC + valid Holder signature on Compact QR
 * 3. ONCHAIN_HASH_BINDING: keccak256(canonical VC) === on-chain vcHash
 * 4. ONCHAIN_REVOCATION_STATUS: on-chain isRevoked === false
 */
export async function verifyPresentation4Steps(
  qr: CompactQrPresentation,
  deps: VerifierDependencies
): Promise<VerificationResult> {
  const totalStart = performance.now();
  const steps: VerificationStepResult[] = [];

  try {
    const tokenId = BigInt(qr.tokenId);

    // Fetch on-chain snapshot + JWT-VC
    const step1Start = performance.now();
    const snapshot = await deps.fetchOnChainSnapshot(qr.contractAddress, tokenId);
    const jwtVc = await deps.fetchJwtVcByCid(snapshot.vcCid);

    // Verify signatures in step 2 (also gives us decoded VC payload for step 1 DID check)
    const step2Start = performance.now();
    const vcSigCheck = await verifyJwtVcSignature(jwtVc, snapshot.issuer);
    const holderSigValid = await verifyCompactQrSignature(qr, snapshot.owner);
    const vcPayload = vcSigCheck.payload.vc;
    const step2Duration = Math.round(performance.now() - step2Start);

    // Complete Step 1: IssuerRegistry active + did:ethr controller check
    const didAuthorized = await deps.resolveIssuerDidAuthorized(vcPayload.issuer.id, snapshot.issuer);
    const step1Passed = snapshot.issuerActive && didAuthorized;
    steps.push({
      step: "ISSUER_DID_AND_REGISTRY",
      passed: step1Passed,
      durationMs: Math.round(performance.now() - step1Start),
      detail: step1Passed
        ? `Issuer ${snapshot.issuer} active in IssuerRegistry and authorized for ${vcPayload.issuer.id}`
        : `Issuer check failed (active=${snapshot.issuerActive}, didAuthorized=${didAuthorized})`
    });

    // Push Step 2
    const step2Passed = vcSigCheck.valid && holderSigValid;
    steps.push({
      step: "VC_VP_SIGNATURES",
      passed: step2Passed,
      durationMs: step2Duration,
      detail: step2Passed
        ? "Issuer JWT-VC signature and Holder QR presentation signature verified"
        : `Signature check failed (issuerVcValid=${vcSigCheck.valid}, holderQrValid=${holderSigValid})`
    });

    // Step 3: On-chain VC hash binding
    const step3Start = performance.now();
    const computedHash = computeCanonicalVcHash(vcPayload);
    const step3Passed = computedHash.toLowerCase() === snapshot.vcHash.toLowerCase();
    steps.push({
      step: "ONCHAIN_HASH_BINDING",
      passed: step3Passed,
      durationMs: Math.round(performance.now() - step3Start),
      detail: step3Passed
        ? `Canonical VC hash matches on-chain anchor (${snapshot.vcHash.slice(0, 14)}...)`
        : `Hash mismatch: computed ${computedHash} != on-chain ${snapshot.vcHash}`
    });

    // Step 4: On-chain revocation status
    const step4Start = performance.now();
    const step4Passed = !snapshot.revocation.isRevoked;
    steps.push({
      step: "ONCHAIN_REVOCATION_STATUS",
      passed: step4Passed,
      durationMs: Math.round(performance.now() - step4Start),
      detail: step4Passed
        ? "Credential is active on-chain (isRevoked = false)"
        : `Credential was REVOKED on-chain at timestamp ${snapshot.revocation.revokedAt}`
    });

    let publicMetadata: PublicCredentialMetadata | undefined;
    try {
      publicMetadata = await deps.fetchPublicMetadataByCid(snapshot.metadataCid);
    } catch {
      // Non-fatal: VC payload already holds core fields
    }

    const status = !step4Passed
      ? "REVOKED"
      : step1Passed && step2Passed && step3Passed
        ? "VALID"
        : "INVALID";

    return {
      status,
      totalDurationMs: Math.round(performance.now() - totalStart),
      steps,
      credential: vcPayload,
      publicMetadata,
      issuerAddress: snapshot.issuer,
      holderAddress: snapshot.owner,
      revocation: snapshot.revocation,
      verifiedAt: new Date().toISOString()
    };
  } catch (err) {
    return {
      status: "ERROR",
      totalDurationMs: Math.round(performance.now() - totalStart),
      steps: [
        ...steps,
        {
          step: "ISSUER_DID_AND_REGISTRY",
          passed: false,
          durationMs: 0,
          detail: err instanceof Error ? err.message : "Unknown verification error"
        }
      ],
      verifiedAt: new Date().toISOString()
    };
  }
}
