"use client";

import { useEffect, useState } from "react";
import {
  createStorageClient,
  decryptPdf,
  parsePdfShareFragment
} from "@ed-blockchain/storage-crypto";
import { createPortalPublicClient } from "@/lib/rpc";

export function usePdfGrant(grantId: string) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [fileName, setFileName] = useState("credential.pdf");
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    let activeUrl: string | null = null;

    async function loadAndDecrypt() {
      try {
        const keyBase64Url = parsePdfShareFragment(window.location.hash);
        if (!keyBase64Url) {
          throw new Error(
            "Thiếu khóa giải mã trong URL fragment (#k=...). Khóa AES-256 chỉ truyền cục bộ tại trình duyệt và không bao giờ gửi lên máy chủ."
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

  return { status, errorMsg, fileName, pdfBlobUrl };
}
