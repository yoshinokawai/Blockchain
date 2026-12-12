import { randomUUID } from "node:crypto";
import type { AccessGrantPayload, AccessGrantResponse, SignedAccessGrant } from "@ed-blockchain/shared-types";
import { verifyMessage } from "viem";

export interface StoredAccessGrant {
  readonly grantId: string;
  readonly payload: AccessGrantPayload;
  readonly createdAt: number;
}

/**
 * Canonical message signed by the Holder wallet to authorize a 24-hour Access Grant.
 */
export function buildAccessGrantSignMessage(payload: AccessGrantPayload): string {
  return [
    "ED-Blockchain Access Grant v1",
    `tokenId:${payload.tokenId}`,
    `chainId:${payload.chainId}`,
    `encryptedPdfCid:${payload.encryptedPdfCid}`,
    `holder:${payload.holderAddress.toLowerCase()}`,
    `issuedAt:${payload.issuedAt}`,
    `expiresAt:${payload.expiresAt}`,
    `nonce:${payload.nonce}`
  ].join("\n");
}

export class AccessGrantManager {
  private readonly grants = new Map<string, StoredAccessGrant>();
  private readonly maxTtlSeconds: number;

  constructor(maxTtlSeconds: number) {
    this.maxTtlSeconds = maxTtlSeconds;
  }

  async createGrant(
    signedGrant: SignedAccessGrant,
    verifyOnChainOwner?: (tokenId: bigint, holder: `0x${string}`) => Promise<boolean>
  ): Promise<AccessGrantResponse> {
    const { payload, signature } = signedGrant;
    const nowSec = Math.floor(Date.now() / 1000);

    if (payload.expiresAt <= nowSec) {
      throw new Error("Access grant is already expired");
    }
    if (payload.expiresAt - payload.issuedAt > this.maxTtlSeconds) {
      throw new Error(`Access grant TTL exceeds maximum allowed (${this.maxTtlSeconds}s)`);
    }

    const message = buildAccessGrantSignMessage(payload);
    const validSig = await verifyMessage({
      address: payload.holderAddress,
      message,
      signature
    });
    if (!validSig) {
      throw new Error("Invalid holder signature on Access Grant");
    }

    if (verifyOnChainOwner) {
      const ownsToken = await verifyOnChainOwner(BigInt(payload.tokenId), payload.holderAddress);
      if (!ownsToken) {
        throw new Error("Holder does not own the specified credential tokenId on-chain");
      }
    }

    const grantId = randomUUID();
    this.grants.set(grantId, {
      grantId,
      payload,
      createdAt: nowSec
    });

    return {
      grantId,
      expiresAt: payload.expiresAt,
      downloadPath: `/grants/${grantId}/file`
    };
  }

  getActiveGrant(grantId: string): StoredAccessGrant {
    const record = this.grants.get(grantId);
    if (!record) {
      throw new Error("Access grant not found");
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec >= record.payload.expiresAt) {
      this.grants.delete(grantId);
      throw new Error("Access grant has expired");
    }
    return record;
  }
}
