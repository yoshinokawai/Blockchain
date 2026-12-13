"use client";

import type {
  EncryptedVaultRecord,
  HexAddress,
  VaultBackupFile
} from "@ed-blockchain/shared-types";
import { fromBase64Url, toBase64Url } from "@ed-blockchain/storage-crypto";

const DB_NAME = "ed-blockchain-ssi-vault";
const DB_VERSION = 1;
const STORE_NAME = "credentials";

interface StoredCipherRecord {
  readonly id: string;
  readonly walletAddress: string;
  readonly ivBase64Url: string;
  readonly ciphertextBase64Url: string;
}

/**
 * EIP-712 typed data signed by the Holder's EOA wallet to unlock their local SSI Vault.
 * Requires RFC 6979 deterministic ECDSA signing (ADR-004).
 */
export function getVaultUnlockTypedData(chainId: number, walletAddress: HexAddress) {
  return {
    domain: {
      name: "ED-Blockchain SSI Vault",
      version: "1",
      chainId
    },
    types: {
      VaultUnlock: [
        { name: "wallet", type: "address" },
        { name: "purpose", type: "string" }
      ]
    },
    primaryType: "VaultUnlock" as const,
    message: {
      wallet: walletAddress,
      purpose: "Unlock local encrypted academic credentials vault (RFC 6979)"
    }
  };
}

/**
 * Derive a 256-bit AES-GCM Vault Master Key in RAM from an EIP-712 signature
 * using HKDF-SHA256. Never persisted to localStorage or IndexedDB.
 */
export async function deriveVaultMasterKey(
  eip712Signature: `0x${string}`,
  walletAddress: HexAddress
): Promise<CryptoKey> {
  const sigBytes = new TextEncoder().encode(eip712Signature);
  const saltBytes = new TextEncoder().encode(`ed-blockchain-vault:${walletAddress.toLowerCase()}`);
  const infoBytes = new TextEncoder().encode("AES-256-GCM-Vault-Master-Key-v1");

  const baseKey = await crypto.subtle.importKey("raw", sigBytes, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: saltBytes,
      info: infoBytes
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
let dbPromise: Promise<IDBDatabase> | null = null;

function openVaultDb(): Promise<IDBDatabase> {
  if (dbPromise) {
    return dbPromise;
  }
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("walletAddress", "walletAddress", { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

async function encryptJson(data: unknown, masterKey: CryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plainBytes = textEncoder.encode(JSON.stringify(data));
  const cipherBuffer = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, masterKey, plainBytes);
  return {
    ivBase64Url: toBase64Url(iv),
    ciphertextBase64Url: toBase64Url(new Uint8Array(cipherBuffer))
  };
}

async function decryptJson<T>(
  ivBase64Url: string,
  ciphertextBase64Url: string,
  masterKey: CryptoKey
): Promise<T> {
  const ivBytes = fromBase64Url(ivBase64Url);
  const cipherBytes = fromBase64Url(ciphertextBase64Url);
  const iv = new Uint8Array(
    ivBytes.buffer.slice(ivBytes.byteOffset, ivBytes.byteOffset + ivBytes.byteLength) as ArrayBuffer
  );
  const cipherBuffer = cipherBytes.buffer.slice(
    cipherBytes.byteOffset,
    cipherBytes.byteOffset + cipherBytes.byteLength
  ) as ArrayBuffer;

  const plainBuffer = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, masterKey, cipherBuffer);
  return JSON.parse(textDecoder.decode(plainBuffer)) as T;
}

export async function saveCredentialToVault(
  walletAddress: HexAddress,
  record: EncryptedVaultRecord,
  masterKey: CryptoKey
): Promise<void> {
  const db = await openVaultDb();
  const encrypted = await encryptJson(record, masterKey);
  const stored: StoredCipherRecord = {
    id: record.id,
    walletAddress: walletAddress.toLowerCase(),
    ...encrypted
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(stored);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadCredentialsFromVault(
  walletAddress: HexAddress,
  masterKey: CryptoKey
): Promise<EncryptedVaultRecord[]> {
  const db = await openVaultDb();
  const rows = await new Promise<StoredCipherRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const index = tx.objectStore(STORE_NAME).index("walletAddress");
    const req = index.getAll(walletAddress.toLowerCase());
    req.onsuccess = () => resolve(req.result as StoredCipherRecord[]);
    req.onerror = () => reject(req.error);
  });

  return Promise.all(
    rows.map((row) => decryptJson<EncryptedVaultRecord>(row.ivBase64Url, row.ciphertextBase64Url, masterKey))
  );
}

/**
 * Export all Holder credentials into an encrypted `.vault.json` backup file.
 */
export async function exportEncryptedVaultBackup(
  walletAddress: HexAddress,
  masterKey: CryptoKey
): Promise<VaultBackupFile> {
  const records = await loadCredentialsFromVault(walletAddress, masterKey);
  const encrypted = await encryptJson(records, masterKey);
  return {
    version: "1.0.0",
    walletAddress,
    kdf: "EIP712-HKDF-SHA256",
    ...encrypted,
    exportedAt: new Date().toISOString()
  };
}

/**
 * Restore credentials from an encrypted `.vault.json` backup file in one atomic IndexedDB transaction.
 */
export async function importEncryptedVaultBackup(
  backup: VaultBackupFile,
  masterKey: CryptoKey
): Promise<number> {
  const records = await decryptJson<EncryptedVaultRecord[]>(
    backup.ivBase64Url,
    backup.ciphertextBase64Url,
    masterKey
  );
  const encryptedRows: StoredCipherRecord[] = await Promise.all(
    records.map(async (record) => {
      const encrypted = await encryptJson(record, masterKey);
      return {
        id: record.id,
        walletAddress: backup.walletAddress.toLowerCase(),
        ...encrypted
      };
    })
  );

  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    for (const row of encryptedRows) {
      store.put(row);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return records.length;
}
