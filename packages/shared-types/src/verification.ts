import type {
  AcademicCredentialVC,
  HexAddress,
  HexBytes32,
  PublicCredentialMetadata
} from "./credential.js";

export type VerificationStatus = "VALID" | "REVOKED" | "INVALID" | "ERROR";

export type VerificationStepId =
  | "ISSUER_DID_AND_REGISTRY"
  | "VC_VP_SIGNATURES"
  | "ONCHAIN_HASH_BINDING"
  | "ONCHAIN_REVOCATION_STATUS";

export interface VerificationStepResult {
  readonly step: VerificationStepId;
  readonly passed: boolean;
  readonly durationMs: number;
  readonly detail: string;
}

export interface RevocationRecord {
  readonly isRevoked: boolean;
  readonly revokedAt: number; // Unix timestamp (0 if active)
  readonly reasonHash: HexBytes32;
}

/**
 * Full 4-step verification output displayed on `(verifier)` portal
 * and logged for latency benchmarking (< 5s target).
 */
export interface VerificationResult {
  readonly status: VerificationStatus;
  readonly totalDurationMs: number;
  readonly steps: readonly VerificationStepResult[];
  readonly credential?: AcademicCredentialVC;
  readonly publicMetadata?: PublicCredentialMetadata;
  readonly issuerAddress?: HexAddress;
  readonly holderAddress?: HexAddress;
  readonly revocation?: RevocationRecord;
  readonly verifiedAt: string;
}
