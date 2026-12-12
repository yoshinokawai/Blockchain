"use client";

import { useState } from "react";

export default function VerifierPage() {
  const [qrInput, setQrInput] = useState("");
  const [summary, setSummary] = useState("Dán payload QR hoặc liên kết xác minh (không cần kết nối ví MetaMask).");

  function handleInspect(e: React.FormEvent) {
    e.preventDefault();
    const byteSize = new TextEncoder().encode(qrInput).byteLength;
    setSummary(
      `Đã nhận payload (${byteSize} bytes). Quy trình xác minh 4 bước (DID & IssuerRegistry -> Chữ ký VC/VP -> Hash On-chain -> isRevoked == false) sẽ được nối với ssi-core ở Tuần 3.`
    );
  }

  return (
    <main style={{ maxWidth: 840, margin: "0 auto" }}>
      <h1>Cổng Xác minh Nhà tuyển dụng (Verifier Portal)</h1>
      <p>
        Route group: <code>(verifier)</code> — Quét QR rút gọn / dán link xác minh 4 bước trong &lt; 5 giây (hoàn toàn không cần cài ví Web3).
      </p>

      <form onSubmit={handleInspect} style={{ display: "grid", gap: "0.75rem", marginTop: "1.5rem" }}>
        <textarea
          rows={4}
          placeholder="Dán payload QR rút gọn (CompactQrPresentation JSON / link xác minh)..."
          value={qrInput}
          onChange={(e) => setQrInput(e.target.value)}
          required
          style={{ padding: "0.5rem" }}
        />
        <button type="submit" style={{ padding: "0.65rem 1rem", cursor: "pointer" }}>
          Kiểm tra Payload Xác minh
        </button>
      </form>

      <pre style={{ marginTop: "1rem", padding: "1rem", background: "#f4f4f5", whiteSpace: "pre-wrap" }}>
        {summary}
      </pre>
    </main>
  );
}
