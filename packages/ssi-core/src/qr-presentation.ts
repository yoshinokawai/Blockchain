import type { CompactQrPresentation, DidString, HexAddress } from "@ed-blockchain/shared-types";
import { verifyMessage, type PublicClient } from "viem";

export interface CreateCompactQrInput {
  readonly chainId: number;
  readonly contractAddress: HexAddress;
  readonly tokenId: string;
  readonly holderDid: DidString;
  readonly nonce: string;
  readonly issuedAt?: number;
}

export function buildCompactQrMessage(
  input: Omit<CompactQrPresentation, "holderSignature">
): string {
  return [
    "ED-Blockchain Compact Presentation v1",
    `chainId:${input.chainId}`,
    `contract:${input.contractAddress.toLowerCase()}`,
    `tokenId:${input.tokenId}`,
    `holderDid:${input.holderDid}`,
    `nonce:${input.nonce}`,
    `issuedAt:${input.issuedAt}`
  ].join("\n");
}

/**
 * Create a compact QR presentation (~350-500 bytes, Option B in ADR-003).
 * Easily scannable by phone cameras from 20-30cm without centralizing VP storage.
 */
export async function createCompactQrPresentation(
  input: CreateCompactQrInput,
  signMessageFn: (message: string) => Promise<`0x${string}`>
): Promise<CompactQrPresentation> {
  const unsigned: Omit<CompactQrPresentation, "holderSignature"> = {
    v: 1,
    chainId: input.chainId,
    contractAddress: input.contractAddress,
    tokenId: input.tokenId,
    holderDid: input.holderDid,
    nonce: input.nonce,
    issuedAt: input.issuedAt ?? Math.floor(Date.now() / 1000)
  };
  const holderSignature = await signMessageFn(buildCompactQrMessage(unsigned));
  return {
    ...unsigned,
    holderSignature
  };
}

/**
 * Verify Holder signature on a Compact QR Presentation.
 * When `publicClient` is provided, delegates to `publicClient.verifyMessage` so BOTH
 * standard EOA wallets AND ERC-4337 Smart Contract Wallets (via ERC-1271 `isValidSignature`)
 * are verified seamlessly on-chain.
 */
export async function verifyCompactQrSignature(
  qr: CompactQrPresentation,
  expectedHolderAddress: HexAddress,
  publicClient?: PublicClient
): Promise<boolean> {
  const { holderSignature, ...unsigned } = qr;
  const message = buildCompactQrMessage(unsigned);
  if (publicClient) {
    return publicClient.verifyMessage({
      address: expectedHolderAddress,
      message,
      signature: holderSignature
    });
  }
  return verifyMessage({
    address: expectedHolderAddress,
    message,
    signature: holderSignature
  });
}

export function serializeCompactQr(qr: CompactQrPresentation): string {
  return JSON.stringify(qr);
}

export function parseCompactQr(raw: string): CompactQrPresentation {
  const parsed = JSON.parse(raw.trim()) as Partial<CompactQrPresentation>;
  if (
    parsed.v !== 1 ||
    typeof parsed.chainId !== "number" ||
    typeof parsed.contractAddress !== "string" ||
    typeof parsed.tokenId !== "string" ||
    typeof parsed.holderDid !== "string" ||
    typeof parsed.nonce !== "string" ||
    typeof parsed.issuedAt !== "number" ||
    typeof parsed.holderSignature !== "string"
  ) {
    throw new Error("Invalid CompactQrPresentation payload");
  }
  return parsed as CompactQrPresentation;
}
