"use client";

import { useCallback, useEffect, useState } from "react";
import type { HexAddress, PublicCredentialMetadata, VerificationResult } from "@ed-blockchain/shared-types";
import {
  createOnChainVerifierDeps,
  parseCompactQr,
  verifyPresentation4Steps
} from "@ed-blockchain/ssi-core";
import { createStorageClient } from "@ed-blockchain/storage-crypto";
import { createPortalPublicClient } from "@/lib/rpc";

export function useVerifierFlow() {
  const [qrInput, setQrInput] = useState("");
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const runVerification = useCallback(async (rawPayload: string) => {
    setErrorMsg(null);
    setResult(null);
    setLoading(true);

    try {
      const qr = parseCompactQr(rawPayload);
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
    verifyCredential
  };
}
