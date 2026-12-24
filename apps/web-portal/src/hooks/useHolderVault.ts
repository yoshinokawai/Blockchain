"use client";

import { useState } from "react";
import QRCode from "qrcode";
import { privateKeyToAccount } from "viem/accounts";
import type { HexAddress } from "@ed-blockchain/shared-types";
import {
  createCompactQrPresentation,
  formatEthrDid,
  serializeCompactQr
} from "@ed-blockchain/ssi-core";
import { createPortalPublicClient } from "@/lib/rpc";
import { deriveVaultMasterKey, loadCredentialsFromVault } from "@/lib/vault";

// Standard Foundry Anvil Account #1 (public dev test key — never use on mainnet/testnet)
const ANVIL_DEMO_HOLDER_KEY =
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d" as const;

export function useHolderVault() {
  const [unlocked, setUnlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recordCount, setRecordCount] = useState(0);
  const [sampleQr, setSampleQr] = useState("");
  const [qrImageDataUrl, setQrImageDataUrl] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function unlockAndGenerateSampleQr() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { env } = createPortalPublicClient();
      const holderAccount = privateKeyToAccount(ANVIL_DEMO_HOLDER_KEY);
      const demoWallet = holderAccount.address as HexAddress;
      const unlockSig = await holderAccount.signMessage({
        message: `ED-Blockchain SSI Vault Unlock:${demoWallet.toLowerCase()}`
      });

      if (typeof window !== "undefined" && window.crypto?.subtle && window.indexedDB) {
        const masterKey = await deriveVaultMasterKey(unlockSig, demoWallet);
        const items = await loadCredentialsFromVault(demoWallet, masterKey);
        setRecordCount(items.length);
      }
      setUnlocked(true);

      const contractAddress = (env.NEXT_PUBLIC_CREDENTIAL_CONTRACT_ADDRESS ??
        "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0") as HexAddress;

      const signedQr = await createCompactQrPresentation(
        {
          chainId: env.NEXT_PUBLIC_CHAIN_ID,
          contractAddress,
          tokenId: "1",
          holderDid: formatEthrDid(env.NEXT_PUBLIC_CHAIN_ID, demoWallet),
          nonce: `n-${Date.now()}`
        },
        (message) => holderAccount.signMessage({ message })
      );

      const serialized = serializeCompactQr(signedQr);
      const dataUrl = await QRCode.toDataURL(serialized, {
        width: 260,
        margin: 2,
        errorCorrectionLevel: "M",
        color: {
          dark: "#0f172a",
          light: "#ffffff"
        }
      });

      setSampleQr(serialized);
      setQrImageDataUrl(dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể mở khóa Vault hoặc tạo mã QR");
    } finally {
      setLoading(false);
    }
  }

  async function copyQrPayload() {
    if (!sampleQr) return;
    await navigator.clipboard.writeText(sampleQr);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function downloadQrPng() {
    if (!qrImageDataUrl) return;
    const link = document.createElement("a");
    link.href = qrImageDataUrl;
    link.download = "ed-blockchain-credential-qr.png";
    link.click();
  }

  const qrByteLength = sampleQr ? new TextEncoder().encode(sampleQr).byteLength : 0;
  const verifyLink = sampleQr ? `/verifier?qr=${encodeURIComponent(sampleQr)}` : "";

  return {
    unlocked,
    loading,
    recordCount,
    sampleQr,
    qrImageDataUrl,
    qrByteLength,
    verifyLink,
    errorMsg,
    copied,
    unlockAndGenerateSampleQr,
    copyQrPayload,
    downloadQrPng
  };
}
