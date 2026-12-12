"use client";

import { useState } from "react";
import { encryptPdf, generateCredentialKey } from "@ed-blockchain/storage-crypto";

export default function IssuerPage() {
  const [studentName, setStudentName] = useState("");
  const [studentWallet, setStudentWallet] = useState("");
  const [major, setMajor] = useState("Khoa học Máy tính");
  const [graduationYear, setGraduationYear] = useState("2026");
  const [statusLog, setStatusLog] = useState<string>("Sẵn sàng cấp phát bằng cấp (ERC721A Soulbound).");

  async function handleDryRunEncrypt(e: React.FormEvent) {
    e.preventDefault();
    const key = await generateCredentialKey();
    const dummyPdf = new TextEncoder().encode(
      `%PDF-1.7 Diploma: ${studentName} | Major: ${major} | Year: ${graduationYear}`
    );
    const envelope = await encryptPdf(dummyPdf, `${studentName || "diploma"}.pdf`, key);
    setStatusLog(
      `Đã mã hóa AES-256-GCM cục bộ (${envelope.ciphertextBase64Url.length} chars). Bước tiếp theo ở Tuần 3: pin IPFS, ký JWT-VC (did:ethr) và gọi mintSingle/mintBatch trên Polygon Amoy.`
    );
  }

  return (
    <main style={{ maxWidth: 840, margin: "0 auto" }}>
      <h1>Cổng Trường Đại học (Issuer Portal)</h1>
      <p>
        Route group: <code>(issuer)</code> — Phát hành đơn lẻ/hàng loạt (ERC721A Soulbound), thu hồi (<code>revoke</code>) &amp; cấp lại (<code>reissue</code>).
      </p>

      <form onSubmit={handleDryRunEncrypt} style={{ display: "grid", gap: "0.75rem", marginTop: "1.5rem" }}>
        <input
          placeholder="Họ và tên sinh viên"
          value={studentName}
          onChange={(e) => setStudentName(e.target.value)}
          required
          style={{ padding: "0.5rem" }}
        />
        <input
          placeholder="Địa chỉ ví sinh viên (0x...)"
          value={studentWallet}
          onChange={(e) => setStudentWallet(e.target.value)}
          required
          style={{ padding: "0.5rem" }}
        />
        <input
          placeholder="Chuyên ngành"
          value={major}
          onChange={(e) => setMajor(e.target.value)}
          style={{ padding: "0.5rem" }}
        />
        <input
          placeholder="Năm tốt nghiệp"
          value={graduationYear}
          onChange={(e) => setGraduationYear(e.target.value)}
          style={{ padding: "0.5rem" }}
        />
        <button type="submit" style={{ padding: "0.65rem 1rem", cursor: "pointer" }}>
          Kiểm thử mã hóa AES-256-GCM (Local Dry-Run)
        </button>
      </form>

      <pre style={{ marginTop: "1rem", padding: "1rem", background: "#f4f4f5", whiteSpace: "pre-wrap" }}>
        {statusLog}
      </pre>
    </main>
  );
}
