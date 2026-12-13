"use client";

import { useState } from "react";
import type { HexAddress } from "@ed-blockchain/shared-types";
import { formatEthrDid, serializeCompactQr } from "@ed-blockchain/ssi-core";
import { deriveVaultMasterKey, loadCredentialsFromVault } from "@/lib/vault";

export function useHolderVault() {
  const [unlocked, setUnlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recordCount, setRecordCount] = useState(0);
  const [sampleQr, setSampleQr] = useState("");
  const [copied, setCopied] = useState(false);

  async function unlockAndGenerateSampleQr() {
    setLoading(true);
    try {
      const demoWallet = "0x000000000000000000000000000000000000dEaD" as HexAddress;
      const demoSig = ("0x" + "ab".repeat(65)) as `0x${string}`;
      const masterKey = await deriveVaultMasterKey(demoSig, demoWallet);
      const items = await loadCredentialsFromVault(demoWallet, masterKey);
      setRecordCount(items.length);
      setUnlocked(true);

      const samplePayload = serializeCompactQr({
        v: 1,
        chainId: 80002,
        contractAddress: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
        tokenId: "1",
        holderDid: formatEthrDid(80002, demoWallet),
        nonce: `n-${Date.now()}`,
        issuedAt: Math.floor(Date.now() / 1000),
        holderSignature: demoSig
      });
      setSampleQr(samplePayload);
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

  const qrByteLength = sampleQr ? new TextEncoder().encode(sampleQr).byteLength : 0;

  return {
    unlocked,
    loading,
    recordCount,
    sampleQr,
    qrByteLength,
    copied,
    unlockAndGenerateSampleQr,
    copyQrPayload
  };
}
