/**
 * Pure domain types for W3C Verifiable Credentials, Presentations,
 * Hybrid IPFS Metadata, and Browser SSI Vault.
 *
 * Architectural Rule: This package MUST NOT import from `@ed-blockchain/contracts`
 * or any runtime crypto/framework library to prevent circular dependencies.
 */

export type HexAddress = `0x${string}`;
export type HexBytes32 = `0x${string}`;
export type DidString = `did:ethr:${string}` | `did:key:${string}`;

/**
 * Public metadata stored in plaintext on IPFS (Hybrid Sharing Model).
 * Contains only minimal non-sensitive fields consented for public verification.
 */
export interface PublicCredentialMetadata {
  readonly schemaVersion: "1.0.0";
  readonly studentId?: string;
  readonly studentFullName: string;
  readonly degreeTitle: string;
  readonly major: string;
  readonly graduationYear: number;
  readonly institutionName: string;
  readonly institutionCode?: string; // Unique university signature code (e.g. "bk24", "a1b1")
  readonly issuerDid: DidString;
  readonly issuedAt: string; // ISO-8601 timestamp
  readonly encryptedPdfCid: string; // IPFS CID of AES-256-GCM ciphertext
}

/**
 * W3C Verifiable Credential `credentialSubject` payload.
 */
export interface AcademicCredentialSubject {
  readonly id: DidString; // Holder DID (did:ethr:amoy:0x... or did:key:...)
  readonly studentId: string;
  readonly fullName: string;
  readonly degreeTitle: string;
  readonly major: string;
  readonly classification?: string;
  readonly graduationYear: number;
  readonly publicMetadataCid: string;
  readonly encryptedPdfCid: string;
}

/**
 * On-chain anchoring reference embedded in VC/QR to bind off-chain signatures
 * with on-chain Soulbound NFT ownership, IPFS VC CID, and revocation status.
 */
export interface OnChainCredentialRef {
  readonly chainId: number;
  readonly contractAddress: HexAddress;
  readonly tokenId: string; // Serialized uint256
  readonly vcHash: HexBytes32; // keccak256(canonical VC)
  readonly vcCid?: string; // IPFS CID of signed JWT-VC (for Option B compact QR)
}

/**
 * W3C Verifiable Credential Data Model (JWT-VC payload representation).
 */
export interface AcademicCredentialVC {
  readonly "@context": readonly string[];
  readonly id: string; // e.g. urn:uuid:...
  readonly type: readonly ["VerifiableCredential", "AcademicCredential"];
  readonly issuer: {
    readonly id: DidString;
    readonly name: string;
    readonly signatureCode?: string;
  };
  readonly issuanceDate: string; // ISO-8601
  readonly expirationDate?: string;
  readonly credentialSubject: AcademicCredentialSubject;
  readonly onChainRef: OnChainCredentialRef;
}

/**
 * Compact QR Presentation Payload (Option B: ~350-500 bytes).
 * Contains only on-chain locator + holder signature + nonce so QR codes
 * scan reliably at 20-30cm without centralizing VP storage on a server.
 * Verifier resolves full JWT-VC from IPFS via on-chain `vcCid`.
 */
export interface CompactQrPresentation {
  readonly v: 1;
  readonly chainId: number;
  readonly contractAddress: HexAddress;
  readonly tokenId: string;
  readonly holderDid: DidString;
  readonly nonce: string;
  readonly issuedAt: number; // Unix seconds
  readonly holderSignature: `0x${string}`;
}

/**
 * Entry stored inside the Holder's encrypted IndexedDB SSI Vault.
 */
export interface EncryptedVaultRecord {
  readonly id: string;
  readonly tokenId: string;
  readonly chainId: number;
  readonly vcJwt: string;
  readonly vcPayload: AcademicCredentialVC;
  /**
   * Per-credential AES-256-GCM symmetric key (base64url),
   * encrypted at rest by the Vault Master Key derived from EIP-712 + HKDF.
   */
  readonly pdfAesKeyBase64Url: string;
  readonly pdfIvBase64Url: string;
  readonly savedAt: string;
}

/**
 * Exportable encrypted vault backup file (.vault.json).
 */
export interface VaultBackupFile {
  readonly version: "1.0.0";
  readonly walletAddress: HexAddress;
  readonly kdf: "EIP712-HKDF-SHA256";
  readonly ivBase64Url: string;
  readonly ciphertextBase64Url: string;
  readonly exportedAt: string;
}

/**
 * Authorized academic institution registered on-chain in `IssuerRegistry`
 * with a unique human-verifiable anti-forgery signature code (e.g. "bk24", "a1b1").
 */
export interface InstitutionRecord {
  readonly id: string;
  readonly name: string;
  readonly hasSignatureCode: boolean;
  readonly issuerAddress: HexAddress;
  readonly did: DidString;
  readonly isActive: boolean;
  readonly studentCount: number;
}

export interface StudentSmartAccountInfo {
  readonly accountAddress: HexAddress;
  readonly ownerAddress: HexAddress;
  readonly guardians: readonly {
    readonly label: string;
    readonly address: HexAddress;
  }[];
  readonly threshold: number;
  readonly recoveryCount: number;
}

/**
 * Directory entry linking a student (`studentId` e.g. "1000") to their university
 * and on-chain Soulbound credential (`tokenId`) for Holder QR lookup & demo workflows.
 */
export interface StudentDirectoryRecord {
  readonly tokenId: string;
  readonly studentId: string;
  readonly fullName: string;
  readonly degreeTitle: string;
  readonly major: string;
  readonly graduationYear: number;
  readonly institutionId: string;
  readonly institutionName: string;
  readonly issuerAddress: HexAddress;
  readonly holderAddress: HexAddress;
  readonly holderDid: DidString;
  readonly vcCid: string;
  readonly metadataCid: string;
  readonly txHash?: HexBytes32;
  readonly status?: "ACTIVE" | "REVOKED";
  readonly revokedReason?: string;
  readonly reissuedToTokenId?: string;
  readonly reissuedFromTokenId?: string;
  readonly walletType?: "EOA" | "ERC4337_SMART_ACCOUNT";
  readonly smartAccount?: StudentSmartAccountInfo;
}
