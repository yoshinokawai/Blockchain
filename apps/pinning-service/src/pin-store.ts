import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface PinResult {
  readonly cid: string;
  readonly sizeBytes: number;
}

/**
 * IPFS Pinning Store:
 * - Production/Testnet: Pins JSON to Pinata via `PINATA_JWT`.
 * - Local Dev (when `PINATA_JWT` is empty): Stores with deterministic `bafklocal...` CID
 *   and optionally persists to a local JSON file so pinned VCs & metadata survive restarts.
 */
export class IpfsPinStore {
  private readonly localStore = new Map<string, string>();
  private readonly pinataJwt?: string;
  private readonly gatewayUrl: string;
  private readonly persistFilePath?: string;

  constructor(pinataJwt: string | undefined, gatewayUrl: string, persistFilePath?: string) {
    this.pinataJwt = pinataJwt;
    this.gatewayUrl = gatewayUrl.replace(/\/+$/, "");
    this.persistFilePath = persistFilePath;
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.persistFilePath || !existsSync(this.persistFilePath)) return;
    try {
      const raw = readFileSync(this.persistFilePath, "utf8");
      const parsed = JSON.parse(raw) as Record<string, string>;
      for (const [cid, serialized] of Object.entries(parsed)) {
        if (typeof serialized === "string") {
          this.localStore.set(cid, serialized);
        }
      }
    } catch (err) {
      console.warn("Failed to load local IPFS store snapshot:", err);
    }
  }

  private saveToDisk(): void {
    if (!this.persistFilePath) return;
    mkdirSync(dirname(this.persistFilePath), { recursive: true });
    const snapshot: Record<string, string> = {};
    for (const [cid, serialized] of this.localStore.entries()) {
      snapshot[cid] = serialized;
    }
    const tmpPath = `${this.persistFilePath}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), "utf8");
    renameSync(tmpPath, this.persistFilePath);
  }

  async pinJson(payload: unknown, name: string): Promise<PinResult> {
    const serialized = JSON.stringify(payload);
    const sizeBytes = Buffer.byteLength(serialized, "utf8");

    if (!this.pinataJwt) {
      const digest = createHash("sha256").update(serialized).digest("hex").slice(0, 46);
      const cid = `bafklocal${digest}`;
      this.localStore.set(cid, serialized);
      this.saveToDisk();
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
