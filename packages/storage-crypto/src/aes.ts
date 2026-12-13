import type { EncryptedPdfEnvelope } from "@ed-blockchain/shared-types";

export const STORAGE_CRYPTO_ALGORITHM = "AES-256-GCM" as const;
export const AES_GCM_IV_BYTE_LENGTH = 12 as const;
export const AES_KEY_BIT_LENGTH = 256 as const;

const BASE64_CHUNK_SIZE = 0x8000; // 32 KB chunks avoid O(N^2) string concat & stack overflow

/**
 * Convert Uint8Array to base64url (browser & Node 20+ compatible, chunked for multi-MB PDFs).
 */
export function toBase64Url(bytes: Uint8Array): string {
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + BASE64_CHUNK_SIZE);
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/**
 * Convert base64url string back to Uint8Array.
 */
export function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Generate a fresh 256-bit random AES-GCM symmetric key (per-credential key)
 * encoded as base64url.
 */
export async function generateCredentialKey(): Promise<string> {
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: AES_KEY_BIT_LENGTH },
    true,
    ["encrypt", "decrypt"]
  );
  const raw = await crypto.subtle.exportKey("raw", key);
  return toBase64Url(new Uint8Array(raw));
}

async function importAesKey(keyBase64Url: string, usages: KeyUsage[]): Promise<CryptoKey> {
  const rawBytes = fromBase64Url(keyBase64Url);
  if (rawBytes.byteLength !== 32) {
    throw new Error(`Invalid AES-256 key length: expected 32 bytes, got ${rawBytes.byteLength}`);
  }
  const keyBuffer = rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + rawBytes.byteLength) as ArrayBuffer;
  return crypto.subtle.importKey("raw", keyBuffer, { name: "AES-GCM" }, false, usages);
}

/**
 * Encrypt a raw PDF file using AES-256-GCM with a random 12-byte IV.
 * Output includes 128-bit GCM authentication tag appended to ciphertext.
 */
export async function encryptPdf(
  pdfBytes: Uint8Array,
  originalFileName: string,
  keyBase64Url: string
): Promise<EncryptedPdfEnvelope> {
  const key = await importAesKey(keyBase64Url, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(AES_GCM_IV_BYTE_LENGTH));
  const plainBuffer = pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength) as ArrayBuffer;

  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plainBuffer
  );

  return {
    algorithm: STORAGE_CRYPTO_ALGORITHM,
    ivBase64Url: toBase64Url(iv),
    mimeType: "application/pdf",
    originalFileName,
    ciphertextBase64Url: toBase64Url(new Uint8Array(encryptedBuffer))
  };
}

/**
 * Decrypt an `EncryptedPdfEnvelope` using AES-256-GCM.
 * Automatically throws if the key is wrong OR if even 1 byte of ciphertext/IV was tampered with.
 */
export async function decryptPdf(
  envelope: EncryptedPdfEnvelope,
  keyBase64Url: string
): Promise<Uint8Array> {
  if (envelope.algorithm !== STORAGE_CRYPTO_ALGORITHM) {
    throw new Error(`Unsupported encryption algorithm: ${envelope.algorithm}`);
  }

  const key = await importAesKey(keyBase64Url, ["decrypt"]);
  const ivBytes = fromBase64Url(envelope.ivBase64Url);
  if (ivBytes.byteLength !== AES_GCM_IV_BYTE_LENGTH) {
    throw new Error(`Invalid IV length: expected ${AES_GCM_IV_BYTE_LENGTH} bytes, got ${ivBytes.byteLength}`);
  }

  const cipherBytes = fromBase64Url(envelope.ciphertextBase64Url);
  const ivBuffer = ivBytes.buffer.slice(ivBytes.byteOffset, ivBytes.byteOffset + ivBytes.byteLength) as ArrayBuffer;
  const cipherBuffer = cipherBytes.buffer.slice(
    cipherBytes.byteOffset,
    cipherBytes.byteOffset + cipherBytes.byteLength
  ) as ArrayBuffer;

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(ivBuffer) },
    key,
    cipherBuffer
  );

  return new Uint8Array(decryptedBuffer);
}

/**
 * Build URL fragment `#k=<base64url>` so the AES key never travels to HTTP servers.
 */
export function buildPdfShareFragment(keyBase64Url: string): string {
  return `#k=${encodeURIComponent(keyBase64Url)}`;
}

/**
 * Extract AES-256 key from `window.location.hash` (e.g. `#k=...`).
 */
export function parsePdfShareFragment(hash: string): string | null {
  const normalized = hash.startsWith("#") ? hash.slice(1) : hash;
  const params = new URLSearchParams(normalized);
  const key = params.get("k");
  return key && key.length > 0 ? key : null;
}
