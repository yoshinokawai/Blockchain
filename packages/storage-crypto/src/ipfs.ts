import type {
  AccessGrantResponse,
  EncryptedPdfEnvelope,
  PublicCredentialMetadata,
  SignedAccessGrant
} from "@ed-blockchain/shared-types";

export interface PinningClientOptions {
  readonly pinningServiceUrl: string;
  readonly ipfsGatewayUrl: string;
  readonly fallbackIpfsGatewayUrl?: string;
  readonly timeoutMs?: number;
}

export interface PinResponse {
  readonly cid: string;
  readonly sizeBytes: number;
}

export interface IssuerAuthHeaders {
  readonly issuerAddress: string;
  readonly signature: string;
  readonly timestamp: number;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function createStorageClient(options: PinningClientOptions) {
  const baseUrl = options.pinningServiceUrl.replace(/\/+$/, "");
  const gatewayUrl = options.ipfsGatewayUrl.replace(/\/+$/, "");
  const fallbackGateway = options.fallbackIpfsGatewayUrl?.replace(/\/+$/, "");
  const timeoutMs = options.timeoutMs ?? 8000;

  return {
    async pinPublicMetadata(
      metadata: PublicCredentialMetadata,
      auth: IssuerAuthHeaders
    ): Promise<PinResponse> {
      const res = await fetchWithTimeout(
        `${baseUrl}/pin/metadata`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-issuer-address": auth.issuerAddress,
            "x-issuer-signature": auth.signature,
            "x-issuer-timestamp": String(auth.timestamp)
          },
          body: JSON.stringify(metadata)
        },
        timeoutMs
      );
      if (!res.ok) {
        throw new Error(`pinPublicMetadata failed (${res.status}): ${await res.text()}`);
      }
      return (await res.json()) as PinResponse;
    },

    async pinEncryptedPdf(
      envelope: EncryptedPdfEnvelope,
      auth: IssuerAuthHeaders
    ): Promise<PinResponse> {
      const res = await fetchWithTimeout(
        `${baseUrl}/pin/encrypted-pdf`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-issuer-address": auth.issuerAddress,
            "x-issuer-signature": auth.signature,
            "x-issuer-timestamp": String(auth.timestamp)
          },
          body: JSON.stringify(envelope)
        },
        timeoutMs
      );
      if (!res.ok) {
        throw new Error(`pinEncryptedPdf failed (${res.status}): ${await res.text()}`);
      }
      return (await res.json()) as PinResponse;
    },

    async createAccessGrant(grant: SignedAccessGrant): Promise<AccessGrantResponse> {
      const res = await fetchWithTimeout(
        `${baseUrl}/grants`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(grant)
        },
        timeoutMs
      );
      if (!res.ok) {
        throw new Error(`createAccessGrant failed (${res.status}): ${await res.text()}`);
      }
      return (await res.json()) as AccessGrantResponse;
    },

    async fetchGrantEncryptedPdf(grantId: string): Promise<EncryptedPdfEnvelope> {
      const res = await fetchWithTimeout(
        `${baseUrl}/grants/${encodeURIComponent(grantId)}/file`,
        { method: "GET" },
        timeoutMs
      );
      if (!res.ok) {
        throw new Error(`fetchGrantEncryptedPdf failed (${res.status}): ${await res.text()}`);
      }
      return (await res.json()) as EncryptedPdfEnvelope;
    },

    async fetchIpfsJson<T>(cid: string): Promise<T> {
      try {
        const res = await fetchWithTimeout(`${gatewayUrl}/${cid}`, { method: "GET" }, timeoutMs);
        if (res.ok) {
          return (await res.json()) as T;
        }
        throw new Error(`Primary gateway HTTP ${res.status}`);
      } catch (primaryErr) {
        if (!fallbackGateway) throw primaryErr;
        const fallbackRes = await fetchWithTimeout(
          `${fallbackGateway}/${cid}`,
          { method: "GET" },
          timeoutMs
        );
        if (!fallbackRes.ok) {
          throw new Error(`Fallback gateway HTTP ${fallbackRes.status}`);
        }
        return (await fallbackRes.json()) as T;
      }
    }
  };
}
