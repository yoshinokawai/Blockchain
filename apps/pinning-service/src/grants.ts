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
  private readonly usedNonces = new Map<string, number>(); // key -> expiresAt
  private readonly maxTtlSeconds: number;
  private readonly maxActiveGrants: number;

  constructor(maxTtlSeconds: number, maxActiveGrants = 10_000) {
    this.maxTtlSeconds = maxTtlSeconds;
    this.maxActiveGrants = maxActiveGrants;
  }

  /**
   * Prune expired grants and expired nonce entries to prevent unbounded memory growth.
   */
  pruneExpired(nowSec = Math.floor(Date.now() / 1000)): number {
    let removed = 0;
    for (const [id, record] of this.grants) {
      if (nowSec >= record.payload.expiresAt) {
        this.grants.delete(id);
        removed += 1;
      }
    }
    for (const [nonceKey, exp] of this.usedNonces) {
      if (nowSec >= exp) {
        this.usedNonces.delete(nonceKey);
      }
    }
    return removed;
  }

  async createGrant(
    signedGrant: SignedAccessGrant,
    verifyOnChainOwner?: (tokenId: bigint, holder: `0x${string}`) => Promise<boolean>
  ): Promise<AccessGrantResponse> {
    const { payload, signature } = signedGrant;
    const nowSec = Math.floor(Date.now() / 1000);
    this.pruneExpired(nowSec);

    if (this.grants.size >= this.maxActiveGrants) {
      throw new Error("Access grant capacity reached; try again later");
    }
    if (payload.expiresAt <= nowSec) {
      throw new Error("Access grant is already expired");
    }
    if (payload.expiresAt - payload.issuedAt > this.maxTtlSeconds) {
      throw new Error(`Access grant TTL exceeds maximum allowed (${this.maxTtlSeconds}s)`);
    }

    const nonceKey = `${payload.holderAddress.toLowerCase()}:${payload.nonce}`;
    if (this.usedNonces.has(nonceKey)) {
      throw new Error("Duplicate Access Grant nonce (replay rejected)");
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
    this.usedNonces.set(nonceKey, payload.expiresAt);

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
