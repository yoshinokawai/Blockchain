import test from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";
import {
  W3C_VC_CONTEXT_V1,
  createCompactQrPresentation,
  formatEthrDid,
  issueJwtVc,
  parseCompactQr,
  parseEthrDid,
  serializeCompactQr,
  validateInstitutionSignatureCode,
  verifyPresentation4Steps
} from "../dist/index.js";

const ISSUER_ACCOUNT = privateKeyToAccount(
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
);
const HOLDER_ACCOUNT = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"
);
const CONTRACT_ADDR = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

function buildSampleVc() {
  const issuerDid = formatEthrDid(80002, ISSUER_ACCOUNT.address);
  const holderDid = formatEthrDid(80002, HOLDER_ACCOUNT.address);

  return {
    "@context": [W3C_VC_CONTEXT_V1],
    id: "urn:uuid:11111111-2222-3333-4444-555555555555",
    type: ["VerifiableCredential", "AcademicCredential"],
    issuer: { id: issuerDid, name: "National University of Technology" },
    issuanceDate: "2026-06-15T00:00:00Z",
    credentialSubject: {
      id: holderDid,
      studentId: "SV20220001",
      fullName: "Nguyen Van A",
      degreeTitle: "Bachelor of Engineering",
      major: "Computer Science",
      graduationYear: 2026,
      publicMetadataCid: "bafkreimeta123",
      encryptedPdfCid: "bafkreipdf123"
    },
    onChainRef: {
      chainId: 80002,
      contractAddress: CONTRACT_ADDR,
      tokenId: "1",
      vcHash: "0x" + "00".repeat(32)
    }
  };
}

test("parseEthrDid accepts Polygon Amoy / Anvil and strictly rejects did:key at runtime", () => {
  const did = formatEthrDid(80002, ISSUER_ACCOUNT.address);
  const parsed = parseEthrDid(did);
  assert.equal(parsed.network, "amoy");
  assert.equal(parsed.address, ISSUER_ACCOUNT.address.toLowerCase());

  assert.throws(() => parseEthrDid("did:key:z6MkhaXgBZDvotDkL5257faiztiGiC2QtKLGpbnnEGta2doK"));
});

test("Compact QR Presentation (Option B) stays well under 600 bytes", async () => {
  const holderDid = formatEthrDid(80002, HOLDER_ACCOUNT.address);
  const qr = await createCompactQrPresentation(
    {
      chainId: 80002,
      contractAddress: CONTRACT_ADDR,
      tokenId: "1",
      holderDid,
      nonce: "n-123456"
    },
    (msg) => HOLDER_ACCOUNT.signMessage({ message: msg })
  );

  const serialized = serializeCompactQr(qr);
  const byteSize = new TextEncoder().encode(serialized).byteLength;
  assert.ok(byteSize < 600, `Expected compact QR < 600 bytes, got ${byteSize} bytes`);

  const reparsed = parseCompactQr(serialized);
  assert.equal(reparsed.tokenId, "1");
});

test("4-step verification returns VALID for active credential and REVOKED after revoke", async () => {
  const vc = buildSampleVc();
  const { jwt, vcHash } = await issueJwtVc(vc, (msg) =>
    ISSUER_ACCOUNT.signMessage({ message: msg })
  );
  const qr = await createCompactQrPresentation(
    {
      chainId: 80002,
      contractAddress: CONTRACT_ADDR,
      tokenId: "1",
      holderDid: vc.credentialSubject.id,
      nonce: "verify-nonce-1"
    },
    (msg) => HOLDER_ACCOUNT.signMessage({ message: msg })
  );

  const makeDeps = (overrides = {}) => ({
    fetchOnChainSnapshot: async () => ({
      owner: HOLDER_ACCOUNT.address,
      vcHash,
      vcCid: "bafkreivc123",
      metadataCid: "bafkreimeta123",
      issuer: ISSUER_ACCOUNT.address,
      issuerActive: true,
      revocation: { isRevoked: false, revokedAt: 0, reasonHash: "0x" + "00".repeat(32) },
      ...overrides
    }),
    resolveIssuerDidAuthorized: async () => true,
    fetchJwtVcByCid: async () => jwt,
    fetchPublicMetadataByCid: async () => ({
      schemaVersion: "1.0.0",
      studentFullName: "Nguyen Van A",
      degreeTitle: "Bachelor of Engineering",
      major: "Computer Science",
      graduationYear: 2026,
      institutionName: "National University of Technology",
      issuerDid: vc.issuer.id,
      issuedAt: vc.issuanceDate,
      encryptedPdfCid: "bafkreipdf123"
    })
  });

  // 1. VALID case
  const validRes = await verifyPresentation4Steps(qr, makeDeps());
  assert.equal(validRes.status, "VALID");
  assert.equal(validRes.steps.length, 4);
  assert.ok(validRes.steps.every((s) => s.passed));

  // 2. REVOKED case (VC still exists off-chain, on-chain isRevoked = true)
  const revokedRes = await verifyPresentation4Steps(
    qr,
    makeDeps({
      revocation: { isRevoked: true, revokedAt: 1734000000, reasonHash: "0x" + "11".repeat(32) }
    })
  );
  assert.equal(revokedRes.status, "REVOKED");
  assert.equal(revokedRes.steps[3].passed, false);

  // 3. TAMPERED on-chain hash mismatch
  const hashMismatchRes = await verifyPresentation4Steps(
    qr,
    makeDeps({ vcHash: "0x" + "ff".repeat(32) })
  );
  assert.equal(hashMismatchRes.status, "INVALID");
  assert.equal(hashMismatchRes.steps[2].passed, false);

  // 4. INACTIVE issuer in IssuerRegistry
  const inactiveIssuerRes = await verifyPresentation4Steps(
    qr,
    makeDeps({ issuerActive: false })
  );
  assert.equal(inactiveIssuerRes.status, "INVALID");
  assert.equal(inactiveIssuerRes.steps[0].passed, false);
});

test("Anti-forgery signatureCode validation & Step 1 cross-university spoofing rejection", async () => {
  assert.equal(validateInstitutionSignatureCode("a1b1").valid, true);
  assert.equal(validateInstitutionSignatureCode("BK24").normalized, "bk24");
  assert.equal(validateInstitutionSignatureCode("abcd").valid, false);
  assert.equal(validateInstitutionSignatureCode("1234").valid, false);
  assert.equal(validateInstitutionSignatureCode("a1b").valid, false);

  const vcWithCode = {
    ...buildSampleVc(),
    issuer: {
      ...buildSampleVc().issuer,
      signatureCode: "bk24"
    }
  };
  const { jwt, vcHash } = await issueJwtVc(vcWithCode, (msg) =>
    ISSUER_ACCOUNT.signMessage({ message: msg })
  );
  const qr = await createCompactQrPresentation(
    {
      chainId: 80002,
      contractAddress: CONTRACT_ADDR,
      tokenId: "1",
      holderDid: vcWithCode.credentialSubject.id,
      nonce: "sigcode-check-1"
    },
    (msg) => HOLDER_ACCOUNT.signMessage({ message: msg })
  );

  const baseDeps = {
    fetchOnChainSnapshot: async () => ({
      owner: HOLDER_ACCOUNT.address,
      vcHash,
      vcCid: "bafkreivc123",
      metadataCid: "bafkreimeta123",
      issuer: ISSUER_ACCOUNT.address,
      issuerActive: true,
      revocation: { isRevoked: false, revokedAt: 0, reasonHash: "0x" + "00".repeat(32) }
    }),
    resolveIssuerDidAuthorized: async () => true,
    fetchJwtVcByCid: async () => jwt,
    fetchPublicMetadataByCid: async () => ({
      schemaVersion: "1.0.0",
      studentId: "1000",
      studentFullName: "Nguyen Van A",
      degreeTitle: "Bachelor of Engineering",
      major: "Computer Science",
      graduationYear: 2026,
      institutionName: "HUST",
      institutionCode: "bk24",
      issuerDid: vcWithCode.issuer.id,
      issuedAt: vcWithCode.issuanceDate,
      encryptedPdfCid: "bafkreipdf123"
    })
  };

  // Matching on-chain signatureCode -> VALID
  const matched = await verifyPresentation4Steps(qr, {
    ...baseDeps,
    fetchIssuerSignatureCode: async () => "bk24"
  });
  assert.equal(matched.status, "VALID");
  assert.equal(matched.steps[0].passed, true);

  // Forged signatureCode (VC claims "bk24", on-chain issuer registered as "cn26") -> INVALID
  const spoofed = await verifyPresentation4Steps(qr, {
    ...baseDeps,
    fetchIssuerSignatureCode: async () => "cn26"
  });
  assert.equal(spoofed.status, "INVALID");
  assert.equal(spoofed.steps[0].passed, false);
});

test("ERC-1271 Smart Account holder verification rotates cleanly after Social Recovery", async () => {
  const vc = buildSampleVc();
  const { jwt, vcHash } = await issueJwtVc(vc, (msg) =>
    ISSUER_ACCOUNT.signMessage({ message: msg })
  );
  const smartAccountAddress = "0x1111111111111111111111111111111111111111";
  const oldQr = await createCompactQrPresentation(
    {
      chainId: 31337,
      contractAddress: CONTRACT_ADDR,
      tokenId: "1",
      holderDid: formatEthrDid(31337, smartAccountAddress),
      nonce: "erc1271-before-recovery"
    },
    (msg) => HOLDER_ACCOUNT.signMessage({ message: msg })
  );

  const makeSmartDeps = (acceptsOldKey) => ({
    fetchOnChainSnapshot: async () => ({
      owner: smartAccountAddress,
      vcHash,
      vcCid: "bafkreivc123",
      metadataCid: "bafkreimeta123",
      issuer: ISSUER_ACCOUNT.address,
      issuerActive: true,
      revocation: { isRevoked: false, revokedAt: 0, reasonHash: "0x" + "00".repeat(32) }
    }),
    resolveIssuerDidAuthorized: async () => true,
    verifyHolderSignature: async () => acceptsOldKey,
    fetchJwtVcByCid: async () => jwt,
    fetchPublicMetadataByCid: async () => ({
      schemaVersion: "1.0.0",
      studentId: "1000",
      studentFullName: "Nguyen Van A",
      degreeTitle: "Bachelor of Engineering",
      major: "Computer Science",
      graduationYear: 2026,
      institutionName: "HUST",
      issuerDid: vc.issuer.id,
      issuedAt: vc.issuanceDate,
      encryptedPdfCid: "bafkreipdf123"
    })
  });

  // Before recovery: ERC-1271 accepts old owner key -> VALID
  const before = await verifyPresentation4Steps(oldQr, makeSmartDeps(true));
  assert.equal(before.status, "VALID");

  // After Social Recovery rotates owner key on the same Smart Account -> old QR is INVALID
  const after = await verifyPresentation4Steps(oldQr, makeSmartDeps(false));
  assert.equal(after.status, "INVALID");
  assert.equal(after.steps[1].passed, false);
});
