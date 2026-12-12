import type { HexAddress } from "./credential.js";

/**
 * Encrypted PDF envelope uploaded to IPFS.
 * Server (`pinning-service`) NEVER receives the symmetric AES key.
 */
export interface EncryptedPdfEnvelope {
  readonly algorithm: "AES-256-GCM";
  readonly ivBase64Url: string; // 12-byte random IV
  readonly mimeType: "application/pdf";
  readonly originalFileName: string;
  readonly ciphertextBase64Url: string;
}

/**
 * Holder-signed 24-hour Access Grant allowing a Verifier to fetch
 * the encrypted PDF ciphertext from `pinning-service`.
 * The decryption key travels strictly in URL fragment (`#k=...`), never to server.
 */
export interface AccessGrantPayload {
  readonly tokenId: string;
  readonly chainId: number;
  readonly encryptedPdfCid: string;
  readonly holderAddress: HexAddress;
  readonly issuedAt: number; // Unix seconds
  readonly expiresAt: number; // Unix seconds (<= issuedAt + 86400)
  readonly nonce: string;
}

export interface SignedAccessGrant {
  readonly payload: AccessGrantPayload;
  readonly signature: `0x${string}`;
}

export interface AccessGrantResponse {
  readonly grantId: string;
  readonly expiresAt: number;
  readonly downloadPath: string; // e.g. /grants/{grantId}/file
}
