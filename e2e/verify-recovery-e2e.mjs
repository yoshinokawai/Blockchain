import assert from "node:assert/strict";
import { createPublicClient, http } from "viem";
import { foundry } from "viem/chains";
import {
  createOnChainVerifierDeps,
  parseCompactQr,
  verifyPresentation4Steps
} from "../packages/ssi-core/dist/index.js";
import { createStorageClient } from "../packages/storage-crypto/dist/index.js";

const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "http://127.0.0.1:8545";
const PINNING_URL = process.env.NEXT_PUBLIC_PINNING_SERVICE_URL ?? "http://localhost:4000";
const IPFS_GATEWAY = process.env.NEXT_PUBLIC_IPFS_GATEWAY_URL ?? "http://localhost:4000/ipfs";
const DID_REGISTRY =
  process.env.NEXT_PUBLIC_DID_REGISTRY_ADDRESS ?? "0x5FbDB2315678afecb367f032d93F642f64180aa3";
const ISSUER_REGISTRY =
  process.env.NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS ?? "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512";

const publicClient = createPublicClient({ chain: foundry, transport: http(RPC_URL) });
const storage = createStorageClient({
  pinningServiceUrl: PINNING_URL,
  ipfsGatewayUrl: IPFS_GATEWAY
});
const deps = createOnChainVerifierDeps({
  publicClient,
  issuerRegistryAddress: ISSUER_REGISTRY,
  didRegistryAddress: DID_REGISTRY,
  fetchJwtVcByCid: async (cid) => {
    const data = await storage.fetchIpfsJson(cid);
    return typeof data === "string" ? data : data.jwt;
  },
  fetchPublicMetadataByCid: (cid) => storage.fetchIpfsJson(cid)
});

async function postJson(path, body = {}) {
  const res = await fetch(`${PINNING_URL}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${path} failed (${res.status}): ${JSON.stringify(data)}`);
  return data;
}

async function verifyTokenQr(serialized) {
  return verifyPresentation4Steps(parseCompactQr(serialized), deps);
}

async function main() {
  const runSuffix = String(Date.now()).slice(-4);

  // === FLOW 1: Atomic reissue() for lost EOA wallet ===
  const s1 = await postJson("/directory/issue", {
    institutionId: "uni-2",
    confirmSignatureCode: "cn26",
    studentId: `91${runSuffix}`,
    fullName: "Test Reissue Student",
    major: "Computer Science",
    graduationYear: 2026
  });
  const oldQr1 = (await postJson(`/directory/students/${s1.tokenId}/qr`)).serialized;
  const vBeforeReissue = await verifyTokenQr(oldQr1);
  assert.equal(vBeforeReissue.status, "VALID");

  const reissued = await postJson(`/directory/students/${s1.tokenId}/reissue`, {
    confirmSignatureCode: "cn26",
    reason: "LOST_WALLET_E2E_TEST"
  });
  const vOldAfterReissue = await verifyTokenQr(oldQr1);
  assert.equal(vOldAfterReissue.status, "REVOKED");

  const newQr1 = (await postJson(`/directory/students/${reissued.newStudent.tokenId}/qr`)).serialized;
  const vNewAfterReissue = await verifyTokenQr(newQr1);
  assert.equal(vNewAfterReissue.status, "VALID");
  console.log(
    `[PASS] Flow 1 (Atomic reissue): Token #${s1.tokenId} -> REVOKED, Token #${reissued.newStudent.tokenId} -> VALID (${vNewAfterReissue.totalDurationMs}ms)`
  );

  // Clean up test student
  await postJson(`/directory/students/${reissued.newStudent.tokenId}/revoke`, {
    confirmSignatureCode: "cn26",
    reason: "E2E_CLEANUP"
  });

  // === FLOW 2: ERC-4337 Smart Account + Social Recovery (2/3 Guardians) + ERC-1271 ===
  const s2 = await postJson("/directory/issue", {
    institutionId: "uni-1",
    confirmSignatureCode: "bk24",
    studentId: `92${runSuffix}`,
    fullName: "Test Social Recovery Student",
    major: "Information Security",
    graduationYear: 2026
  });

  const upgraded = await postJson(`/directory/students/${s2.tokenId}/enable-smart-account`);
  const aaTokenId = upgraded.newStudent.tokenId;
  const aaAddress = upgraded.newStudent.holderAddress;
  assert.equal(upgraded.newStudent.walletType, "ERC4337_SMART_ACCOUNT");

  // Sign QR with initial Smart Account owner -> Verifier checks ERC-1271 isValidSignature on-chain!
  const aaQrOld = (await postJson(`/directory/students/${aaTokenId}/qr`)).serialized;
  const vAaBefore = await verifyTokenQr(aaQrOld);
  assert.equal(vAaBefore.status, "VALID");

  // Execute 2-of-3 Guardian Social Recovery on-chain -> rotates owner on SAME Smart Account & SAME tokenId!
  const recovered = await postJson(`/directory/students/${aaTokenId}/social-recovery`);
  assert.equal(recovered.student.tokenId, aaTokenId);
  assert.equal(recovered.student.holderAddress, aaAddress);
  assert.notEqual(recovered.newOwner, recovered.previousOwner);

  // Old QR (signed by lost owner key) MUST now fail Step 2 via ERC-1271!
  const vAaOldAfter = await verifyTokenQr(aaQrOld);
  assert.equal(vAaOldAfter.status, "INVALID");
  assert.equal(vAaOldAfter.steps[1].passed, false);

  // New QR (signed by recovered owner key) MUST pass all 4 steps on the EXACT SAME tokenId!
  const aaQrNew = (await postJson(`/directory/students/${aaTokenId}/qr`)).serialized;
  const vAaNewAfter = await verifyTokenQr(aaQrNew);
  assert.equal(vAaNewAfter.status, "VALID");

  console.log(
    `[PASS] Flow 2 (ERC-4337 Social Recovery + ERC-1271): SAME Token #${aaTokenId} & SAME Smart Account ${aaAddress.slice(0, 10)}... | Old QR -> INVALID | New QR -> VALID (${vAaNewAfter.totalDurationMs}ms)`
  );

  // Clean up test student
  await postJson(`/directory/students/${aaTokenId}/revoke`, {
    confirmSignatureCode: "bk24",
    reason: "E2E_CLEANUP"
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
