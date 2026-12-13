"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  createStorageClient,
  decryptPdf,
  parsePdfShareFragment
} from "@ed-blockchain/storage-crypto";
import { createPortalPublicClient } from "@/lib/rpc";

export default function VerifierPdfGrantPage() {
  const params = useParams<{ grantId: string }>();
  const grantId = params?.grantId ?? "";

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [fileName, setFileName] = useState<string>("credential.pdf");
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    let activeUrl: string | null = null;

    async function loadAndDecrypt() {
      try {
        const keyBase64Url = parsePdfShareFragment(window.location.hash);
        if (!keyBase64Url) {
          throw new Error(
            "Thiếu khóa giải mã trong URL fragment (#k=...). Khóa AES-256 chỉ truyền cục bộ ở trình duyệt và không bao giờ lưu trên server."
          );
        }

        const { env } = createPortalPublicClient();
        const storage = createStorageClient({
          pinningServiceUrl: env.NEXT_PUBLIC_PINNING_SERVICE_URL,
          ipfsGatewayUrl: env.NEXT_PUBLIC_IPFS_GATEWAY_URL
        });

        const envelope = await storage.fetchGrantEncryptedPdf(grantId);
        const plainBytes = await decryptPdf(envelope, keyBase64Url);

        const pdfBuffer = plainBytes.buffer.slice(
          plainBytes.byteOffset,
          plainBytes.byteOffset + plainBytes.byteLength
        ) as ArrayBuffer;
        const blob = new Blob([pdfBuffer], { type: "application/pdf" });
        activeUrl = URL.createObjectURL(blob);

        setFileName(envelope.originalFileName || "credential.pdf");
        setPdfBlobUrl(activeUrl);
        setStatus("ready");
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Không thể tải hoặc giải mã tệp PDF");
        setStatus("error");
      }
    }

    if (grantId) {
      void loadAndDecrypt();
    }

    return () => {
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [grantId]);

  return (
    <main style={{ maxWidth: 900, margin: "0 auto" }}>
      <h1>Xem Tệp PDF Gốc (Access Grant 24h)</h1>
      <p style={{ padding: "0.75rem", background: "#ecfdf5", border: "1px solid #a7f3d0" }}>
        🔒 <strong>Zero-Knowledge Client-Side Decryption:</strong> Ciphertext tải từ{" "}
        <code>pinning-service</code> theo quyền tạm 24h; khóa <code>AES-256-GCM</code> lấy từ{" "}
        <code>#k=...</code> và giải mã 100% trong trình duyệt.
      </p>

      {status === "loading" && <p>Đang tải ciphertext PDF và giải mã AES-256-GCM cục bộ...</p>}

      {status === "error" && (
        <div style={{ padding: "1rem", background: "#fee2e2", color: "#991b1b" }}>
          <strong>Truy cập bị từ chối / Lỗi giải mã:</strong> {errorMsg}
        </div>
      )}

      {status === "ready" && pdfBlobUrl && (
        <section style={{ marginTop: "1rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.75rem" }}>
            <span>
              Tệp gốc: <strong>{fileName}</strong>
            </span>
            <a href={pdfBlobUrl} download={fileName}>
              Tải xuống PDF đã giải mã
            </a>
          </div>
          <iframe
            src={pdfBlobUrl}
            title={fileName}
            style={{ width: "100%", height: "75vh", border: "1px solid #d4d4d8" }}
          />
        </section>
      )}
    </main>
  );
}
