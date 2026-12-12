import type { AcademicCredentialVC, HexAddress, HexBytes32 } from "@ed-blockchain/shared-types";
import { keccak256, toBytes, verifyMessage } from "viem";

export const W3C_VC_CONTEXT_V1 = "https://www.w3.org/2018/credentials/v1" as const;

export interface JwtVcHeader {
  readonly alg: "ES256K-R";
  readonly typ: "JWT";
}

export interface JwtVcPayload {
  readonly iss: string;
  readonly sub: string;
  readonly nbf: number;
  readonly jti: string;
  readonly vc: AcademicCredentialVC;
}

function encodeBase64UrlJson(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (segment.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

/**
 * Deterministic `keccak256` hash of a canonicalized `AcademicCredentialVC`.
 * Anchored on-chain in `AcademicCredential.sol` (`vcHash`) to cryptographically bind VC <-> SBT.
 */
export function computeCanonicalVcHash(vc: AcademicCredentialVC): HexBytes32 {
  const canonicalJson = JSON.stringify(sortKeysDeep(vc));
  return keccak256(toBytes(canonicalJson));
}

/**
 * Issue a W3C-aligned compact JWT-VC signed by the Issuer's Ethereum key (EIP-191).
 */
export async function issueJwtVc(
  vc: AcademicCredentialVC,
  signMessageFn: (message: string) => Promise<`0x${string}`>
): Promise<{ readonly jwt: string; readonly vcHash: HexBytes32 }> {
  const header: JwtVcHeader = { alg: "ES256K-R", typ: "JWT" };
  const payload: JwtVcPayload = {
    iss: vc.issuer.id,
    sub: vc.credentialSubject.id,
    nbf: Math.floor(new Date(vc.issuanceDate).getTime() / 1000),
    jti: vc.id,
    vc
  };

  const signingInput = `${encodeBase64UrlJson(header)}.${encodeBase64UrlJson(payload)}`;
  const signature = await signMessageFn(signingInput);
  const jwt = `${signingInput}.${signature}`;
  const vcHash = computeCanonicalVcHash(vc);

  return { jwt, vcHash };
}

export function decodeJwtVc(jwt: string): {
  readonly header: JwtVcHeader;
  readonly payload: JwtVcPayload;
  readonly signingInput: string;
  readonly signature: `0x${string}`;
} {
  const parts = jwt.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed JWT-VC: expected 3 dot-separated segments");
  }
  const [hSeg, pSeg, sigSeg] = parts;
  return {
    header: decodeBase64UrlJson<JwtVcHeader>(hSeg!),
    payload: decodeBase64UrlJson<JwtVcPayload>(pSeg!),
    signingInput: `${hSeg}.${pSeg}`,
    signature: sigSeg as `0x${string}`
  };
}

export async function verifyJwtVcSignature(
  jwt: string,
  expectedIssuerAddress: HexAddress
): Promise<{ readonly valid: boolean; readonly payload: JwtVcPayload }> {
  const decoded = decodeJwtVc(jwt);
  const valid = await verifyMessage({
    address: expectedIssuerAddress,
    message: decoded.signingInput,
    signature: decoded.signature
  });
  return { valid, payload: decoded.payload };
}
