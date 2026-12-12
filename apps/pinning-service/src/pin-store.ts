import { createHash } from "node:crypto";

export interface PinResult {
  readonly cid: string;
  readonly sizeBytes: number;
}

/**
 * IPFS Pinning Store:
 * - Production/Testnet: Pins JSON to Pinata via `PINATA_JWT`.
 * - Local Dev (when `PINATA_JWT` is empty): Stores in-memory with deterministic `bafk...` CID
 *   so local testing works without burning Pinata free-tier quota.
 */
export class IpfsPinStore {
  private readonly localStore = new Map<string, string>();
  private readonly pinataJwt?: string;
  private readonly gatewayUrl: string;

  constructor(pinataJwt: string | undefined, gatewayUrl: string) {
    this.pinataJwt = pinataJwt;
    this.gatewayUrl = gatewayUrl.replace(/\/+$/, "");
  }

  async pinJson(payload: unknown, name: string): Promise<PinResult> {
    const serialized = JSON.stringify(payload);
    const sizeBytes = Buffer.byteLength(serialized, "utf8");

    if (!this.pinataJwt) {
      const digest = createHash("sha256").update(serialized).digest("hex").slice(0, 46);
      const cid = `bafklocal${digest}`;
      this.localStore.set(cid, serialized);
      return { cid, sizeBytes };
    }

    const res = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.pinataJwt}`
      },
      body: JSON.stringify({
        pinataMetadata: { name },
        pinataContent: payload
      })
    });

    if (!res.ok) {
      throw new Error(`Pinata pinJSONToIPFS failed (${res.status}): ${await res.text()}`);
    }

    const data = (await res.json()) as { IpfsHash: string };
    return { cid: data.IpfsHash, sizeBytes };
  }

  async fetchJson(cid: string): Promise<unknown> {
    const localHit = this.localStore.get(cid);
    if (localHit !== undefined) {
      return JSON.parse(localHit) as unknown;
    }

    const res = await fetch(`${this.gatewayUrl}/${cid}`);
    if (!res.ok) {
      throw new Error(`IPFS gateway fetch failed (${res.status}) for CID ${cid}`);
    }
    return (await res.json()) as unknown;
  }
}
