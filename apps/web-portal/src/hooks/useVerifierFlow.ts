"use client";

import { useCallback, useEffect, useState } from "react";
import jsQR from "jsqr";
import type {
  HexAddress,
  PublicCredentialMetadata,
  VerificationResult
} from "@ed-blockchain/shared-types";
import {
  createOnChainVerifierDeps,
  parseCompactQr,
  verifyPresentation4Steps
} from "@ed-blockchain/ssi-core";
import { createStorageClient } from "@ed-blockchain/storage-crypto";
import { createPortalPublicClient } from "@/lib/rpc";

function extractPayloadFromQrText(rawText: string): string {
  const trimmed = rawText.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const url = new URL(trimmed);
      const qrParam = url.searchParams.get("qr");
      if (qrParam) return qrParam;
    } catch {
      // Fall through to raw payload parsing
    }
  }
  return trimmed;
}

async function decodeImageFileToQrText(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Trình duyệt không hỗ trợ Canvas 2D để giải mã ảnh QR.");
    }
    ctx.drawImage(bitmap, 0, 0);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: "attemptBoth"
    });
    if (!decoded || !decoded.data) {
      throw new Error(
        "Không tìm thấy mã QR hợp lệ trong ảnh đã tải lên. Hãy chọn ảnh QR rõ nét (.png / .jpg)."
      );
    }
    return decoded.data;
  } finally {
    bitmap.close();
  }
}

export function useVerifierFlow() {
  const [qrInput, setQrInput] = useState("");
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [decodingImage, setDecodingImage] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);

  const runVerification = useCallback(async (rawPayload: string) => {
    setErrorMsg(null);
    setResult(null);
    setLoading(true);

    try {
      const normalizedPayload = extractPayloadFromQrText(rawPayload);
      const qr = parseCompactQr(normalizedPayload);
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
  }, []);

  async function verifyCredential(e: React.FormEvent) {
    e.preventDefault();
    await runVerification(qrInput);
  }

  async function handleQrImageUpload(file: File | null) {
    if (!file) return;
    setErrorMsg(null);
    setResult(null);
    setDecodingImage(true);
    setUploadedFileName(file.name);

    const previewUrl = URL.createObjectURL(file);
    setUploadedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return previewUrl;
    });

    try {
      const qrText = await decodeImageFileToQrText(file);
      const payload = extractPayloadFromQrText(qrText);
      setQrInput(payload);
      setDecodingImage(false);
      await runVerification(payload);
    } catch (err) {
      setDecodingImage(false);
      setErrorMsg(err instanceof Error ? err.message : "Không thể đọc mã QR từ ảnh");
    }
  }

  useEffect(() => {
    return () => {
      if (uploadedPreviewUrl) {
        URL.revokeObjectURL(uploadedPreviewUrl);
      }
    };
  }, [uploadedPreviewUrl]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const qrParam = params.get("qr");
    if (qrParam) {
      setQrInput(qrParam);
      void runVerification(qrParam);
    }
  }, [runVerification]);

  return {
    qrInput,
    setQrInput,
    result,
    errorMsg,
    loading,
    decodingImage,
    uploadedFileName,
    uploadedPreviewUrl,
    verifyCredential,
    handleQrImageUpload
  };
}
