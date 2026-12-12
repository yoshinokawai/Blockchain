"use client";

import { useState } from "react";
import type { HexAddress } from "@ed-blockchain/shared-types";
import { deriveVaultMasterKey, loadCredentialsFromVault } from "@/lib/vault";

export default function HolderPage() {
  const [vaultState, setVaultState] = useState<string>("Chưa mở khóa SSI Vault (IndexedDB).");
  const [recordCount, setRecordCount] = useState<number>(0);

  async function handleDemoUnlock() {
    const demoWallet = "0x000000000000000000000000000000000000dEaD" as HexAddress;
    const demoSig = ("0x" + "ab".repeat(65)) as `0x${string}`;
    const masterKey = await deriveVaultMasterKey(demoSig, demoWallet);
    const items = await loadCredentialsFromVault(demoWallet, masterKey);
    setRecordCount(items.length);
    setVaultState(
      `Đã mở khóa SSI Vault bằng HKDF-SHA256 trong RAM. Hiện có ${items.length} bằng cấp đã mã hóa trong IndexedDB.`
    );
  }

  return (
    <main style={{ maxWidth: 840, margin: "0 auto" }}>
      <h1>Ví SSI Sinh viên (Holder Vault)</h1>
      <p>
        Route group: <code>(holder)</code> — Lưu trữ VC và khóa PDF trong IndexedDB mã hóa (EIP-712 + HKDF-SHA256), tạo mã QR rút gọn (~400B) &amp; Access Grant 24h.
      </p>

      <div style={{ marginTop: "1.5rem", display: "flex", gap: "0.75rem" }}>
        <button type="button" onClick={handleDemoUnlock} style={{ padding: "0.65rem 1rem", cursor: "pointer" }}>
          Mở khóa SSI Vault (HKDF Demo)
        </button>
      </div>

      <pre style={{ marginTop: "1rem", padding: "1rem", background: "#f4f4f5", whiteSpace: "pre-wrap" }}>
        {vaultState} (Records: {recordCount})
      </pre>
    </main>
  );
}
