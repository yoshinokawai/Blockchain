import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPdfShareFragment,
  decryptPdf,
  encryptPdf,
  fromBase64Url,
  generateCredentialKey,
  parsePdfShareFragment,
  toBase64Url
} from "../dist/aes.js";

test("AES-256-GCM encryptPdf and decryptPdf round-trip", async () => {
  const key = await generateCredentialKey();
  const samplePdf = new TextEncoder().encode("%PDF-1.7 ED-Blockchain Diploma Sample Content");

  const envelope = await encryptPdf(samplePdf, "diploma-2026.pdf", key);
  assert.equal(envelope.algorithm, "AES-256-GCM");
  assert.equal(envelope.mimeType, "application/pdf");

  const decrypted = await decryptPdf(envelope, key);
  assert.deepEqual(decrypted, samplePdf);
});

test("AES-256-GCM rejects 1-byte ciphertext tampering (GCM AuthTag)", async () => {
  const key = await generateCredentialKey();
  const samplePdf = new TextEncoder().encode("%PDF-1.7 Tamper Test");
  const envelope = await encryptPdf(samplePdf, "tamper.pdf", key);

  const bytes = fromBase64Url(envelope.ciphertextBase64Url);
  bytes[0] = bytes[0] ^ 0xff; // Flip bits in first byte
  const tamperedEnvelope = {
    ...envelope,
    ciphertextBase64Url: toBase64Url(bytes)
  };

  await assert.rejects(async () => {
    await decryptPdf(tamperedEnvelope, key);
  });
});

test("AES-256-GCM rejects wrong key", async () => {
  const key1 = await generateCredentialKey();
  const key2 = await generateCredentialKey();
  const samplePdf = new TextEncoder().encode("%PDF-1.7 Wrong Key Test");
  const envelope = await encryptPdf(samplePdf, "wrong-key.pdf", key1);

  await assert.rejects(async () => {
    await decryptPdf(envelope, key2);
  });
});

test("URL fragment #k= builder and parser", async () => {
  const key = await generateCredentialKey();
  const fragment = buildPdfShareFragment(key);
  assert.ok(fragment.startsWith("#k="));
  assert.equal(parsePdfShareFragment(fragment), key);
  assert.equal(parsePdfShareFragment(""), null);
});
