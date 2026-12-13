import test from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";
import {
  decryptPdf,
  encryptPdf,
  fromBase64Url,
  generateCredentialKey,
  toBase64Url
} from "../packages/storage-crypto/dist/index.js";
import {
  W3C_VC_CONTEXT_V1,
  createCompactQrPresentation,
  formatEthrDid,
  issueJwtVc,
  parseEthrDid,
  verifyPresentation4Steps
} from "../packages/ssi-core/dist/index.js";
import {
  AccessGrantManager,
  buildAccessGrantSignMessage
} from "../apps/pinning-service/dist/grants.js";

const ISSUER = privateKeyToAccount(
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
);
const HOLDER = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"
);
const ATTACKER = privateKeyToAccount(
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a"
);
const CONTRACT = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

function makeVc() {
  return {
    "@context": [W3C_VC_CONTEXT_V1],
    id: "urn:uuid:stride-poc-0001",
    type: ["VerifiableCredential", "AcademicCredential"],
    issuer: { id: formatEthrDid(80002, ISSUER.address), name: "National University" },
    issuanceDate: "2026-06-15T00:00:00Z",
    credentialSubject: {
      id: formatEthrDid(80002, HOLDER.address),
      studentId: "SV20229999",
      fullName: "Tran Thi B",
      degreeTitle: "Bachelor of Science",
      major: "Information Security",
      graduationYear: 2026,
      publicMetadataCid: "bafkreimeta-stride",
      encryptedPdfCid: "bafkreipdf-stride"
    },
    onChainRef: {
      chainId: 80002,
      contractAddress: CONTRACT,
      tokenId: "42",
      vcHash: "0x" + "00".repeat(32)
    }
  };
}

test("[STRIDE-S] Spoofing: Forged Holder QR signature is rejected in Step 2", async () => {
  const vc = makeVc();
  const { jwt, vcHash } = await issueJwtVc(vc, (m) => ISSUER.signMessage({ message: m }));

  // Attacker signs QR pretending to be Holder
  const forgedQr = await createCompactQrPresentation(
    {
      chainId: 80002,
      contractAddress: CONTRACT,
      tokenId: "42",
      holderDid: vc.credentialSubject.id,
      nonce: "spoof-1"
    },
    (m) => ATTACKER.signMessage({ message: m })
  );

  const res = await verifyPresentation4Steps(forgedQr, {
    fetchOnChainSnapshot: async () => ({
      owner: HOLDER.address,
      vcHash,
      vcCid: "bafkreivc-stride",
      metadataCid: "bafkreimeta-stride",
      issuer: ISSUER.address,
      issuerActive: true,
      revocation: { isRevoked: false, revokedAt: 0, reasonHash: "0x" + "00".repeat(32) }
    }),
    resolveIssuerDidAuthorized: async () => true,
    fetchJwtVcByCid: async () => jwt,
    fetchPublicMetadataByCid: async () => {
      throw new Error("skip");
    }
  });

  assert.equal(res.status, "INVALID");
  assert.equal(res.steps[1].step, "VC_VP_SIGNATURES");
  assert.equal(res.steps[1].passed, false);
});

test("[STRIDE-T] Tampering: 1-byte PDF ciphertext modification fails AES-256-GCM AuthTag", async () => {
  const key = await generateCredentialKey();
  const original = new TextEncoder().encode("%PDF-1.7 Official Diploma GPA 3.1");
  const envelope = await encryptPdf(original, "official.pdf", key);

  const tamperedBytes = fromBase64Url(envelope.ciphertextBase64Url);
  tamperedBytes[tamperedBytes.length - 1] ^= 0x01; // Flip 1 bit in GCM tag / ciphertext

  await assert.rejects(async () => {
    await decryptPdf({ ...envelope, ciphertextBase64Url: toBase64Url(tamperedBytes) }, key);
  });
});

test("[STRIDE-R] Repudiation / Replay: Revoked credential replayed by Holder is flagged REVOKED", async () => {
  const vc = makeVc();
  const { jwt, vcHash } = await issueJwtVc(vc, (m) => ISSUER.signMessage({ message: m }));
  const qr = await createCompactQrPresentation(
    {
      chainId: 80002,
      contractAddress: CONTRACT,
      tokenId: "42",
      holderDid: vc.credentialSubject.id,
      nonce: "replay-1"
    },
    (m) => HOLDER.signMessage({ message: m })
  );

  const res = await verifyPresentation4Steps(qr, {
    fetchOnChainSnapshot: async () => ({
      owner: HOLDER.address,
      vcHash,
      vcCid: "bafkreivc-stride",
      metadataCid: "bafkreimeta-stride",
      issuer: ISSUER.address,
      issuerActive: true,
      revocation: { isRevoked: true, revokedAt: 1734050000, reasonHash: "0x" + "aa".repeat(32) }
    }),
    resolveIssuerDidAuthorized: async () => true,
    fetchJwtVcByCid: async () => jwt,
    fetchPublicMetadataByCid: async () => {
      throw new Error("skip");
    }
  });

  assert.equal(res.status, "REVOKED");
  assert.equal(res.steps[3].step, "ONCHAIN_REVOCATION_STATUS");
  assert.equal(res.steps[3].passed, false);
});

test("[STRIDE-I] Information Disclosure: Ciphertext cannot be decrypted without #k key", async () => {
  const realKey = await generateCredentialKey();
  const guessedKey = await generateCredentialKey();
  const secretPdf = new TextEncoder().encode("%PDF-1.7 Confidential Student Transcript");
  const envelope = await encryptPdf(secretPdf, "transcript.pdf", realKey);

  // Confirm plaintext does not appear inside base64url ciphertext
  assert.equal(envelope.ciphertextBase64Url.includes("Confidential"), false);
  await assert.rejects(async () => decryptPdf(envelope, guessedKey));
});

test("[STRIDE-D] Denial of Service / Quota: Access Grant exceeding 24h TTL is rejected", async () => {
  const mgr = new AccessGrantManager(86400);
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    tokenId: "42",
    chainId: 80002,
    encryptedPdfCid: "bafkreipdf-stride",
    holderAddress: HOLDER.address,
    issuedAt: now,
    expiresAt: now + 86400 * 7, // Attacker asks for 7-day grant
    nonce: "dos-ttl-1"
  };
  const signature = await HOLDER.signMessage({ message: buildAccessGrantSignMessage(payload) });

  await assert.rejects(async () => mgr.createGrant({ payload, signature }, async () => true));
});

test("[STRIDE-E] Elevation / Downgrade: Silent downgrade to did:key is strictly blocked", () => {
  assert.throws(() => parseEthrDid("did:key:z6MkpTHR8VNsBxYAAWHut2Geadd9jSwuBV8xRoAnwWsdvktH"));
});
