"use client";

import { useState } from "react";
import type { HexAddress, PublicCredentialMetadata, VerificationResult } from "@ed-blockchain/shared-types";
import {
  createOnChainVerifierDeps,
  parseCompactQr,
  verifyPresentation4Steps
} from "@ed-blockchain/ssi-core";
import { createStorageClient } from "@ed-blockchain/storage-crypto";
import { createPortalPublicClient } from "@/lib/rpc";

export default function VerifierPage() {
  const [qrInput, setQrInput] = useState("");
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setResult(null);
    setLoading(true);

    try {
      const qr = parseCompactQr(qrInput);
      const { env, publicClient } = createPortalPublicClient();

      if (!env.NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS || !env.NEXT_PUBLIC_DID_REGISTRY_ADDRESS) {
        throw new Error(
          "Chưa cấu hình NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS hoặc NEXT_PUBLIC_DID_REGISTRY_ADDRESS trong .env"
        );
      }

      const storage = createStorageClient({
        pinningServiceUrl: env.NEXT_PUBLIC_PINNING_SERVICE_URL,
        ipfsGatewayUrl: env.NEXT_PUBLIC_IPFS_GATEWAY_URL
      });

      const deps = createOnChainVerifierDeps({
        publicClient,
        issuerRegistryAddress: env.NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS as HexAddress,
        didRegistryAddress: env.NEXT_PUBLIC_DID_REGISTRY_ADDRESS as HexAddress,
        fetchJwtVcByCid: async (vcCid) => {
          const data = await storage.fetchIpfsJson<{ jwt: string } | string>(vcCid);
          return typeof data === "string" ? data : data.jwt;
        },
        fetchPublicMetadataByCid: (metadataCid) =>
          storage.fetchIpfsJson<PublicCredentialMetadata>(metadataCid)
      });

      const verification = await verifyPresentation4Steps(qr, deps);
      setResult(verification);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi xác minh payload");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 840, margin: "0 auto" }}>
      <h1>Cổng Xác minh Nhà tuyển dụng (Verifier Portal)</h1>
      <p>
        Route group: <code>(verifier)</code> — Xác minh 4 bước bắt buộc trong &lt; 5 giây (không cần cài ví Web3).
      </p>

      <form onSubmit={handleVerify} style={{ display: "grid", gap: "0.75rem", marginTop: "1.5rem" }}>
        <textarea
          rows={5}
          placeholder="Dán payload QR rút gọn (CompactQrPresentation JSON ~400 bytes)..."
          value={qrInput}
          onChange={(e) => setQrInput(e.target.value)}
          required
          style={{ padding: "0.5rem", fontFamily: "monospace" }}
        />
        <button type="submit" disabled={loading} style={{ padding: "0.65rem 1rem", cursor: "pointer" }}>
          {loading ? "Đang xác minh 4 bước trên chuỗi..." : "Xác minh Bằng cấp"}
        </button>
      </form>

      {errorMsg && (
        <div style={{ marginTop: "1rem", padding: "1rem", background: "#fee2e2", color: "#991b1b" }}>
          <strong>Lỗi:</strong> {errorMsg}
        </div>
      )}

      {result && (
        <section style={{ marginTop: "1.5rem", padding: "1rem", border: "1px solid #d4d4d8" }}>
          <h2>
            Kết quả: {result.status} ({result.totalDurationMs} ms)
          </h2>
          <ul>
            {result.steps.map((s) => (
              <li key={s.step} style={{ marginBottom: "0.5rem" }}>
                <strong>{s.passed ? "✅" : "❌"} {s.step}</strong> ({s.durationMs} ms) — {s.detail}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
