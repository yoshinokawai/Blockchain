import test from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";
import { AccessGrantManager, buildAccessGrantSignMessage } from "../dist/grants.js";
import { IpfsPinStore } from "../dist/pin-store.js";

const HOLDER_ACCOUNT = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"
);
const ATTACKER_ACCOUNT = privateKeyToAccount(
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a"
);

async function makeSignedGrant(overrides = {}, signer = HOLDER_ACCOUNT) {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    tokenId: "1",
    chainId: 80002,
    encryptedPdfCid: "bafklocaltestcid123",
    holderAddress: HOLDER_ACCOUNT.address,
    issuedAt: nowSec,
    expiresAt: nowSec + 3600, // 1 hour (< 24h max)
    nonce: `nonce-${nowSec}`,
    ...overrides
  };
  const signature = await signer.signMessage({
    message: buildAccessGrantSignMessage(payload)
  });
  return { payload, signature };
}

test("AccessGrantManager creates and serves a valid <= 24h grant", async () => {
  const manager = new AccessGrantManager(86400);
  const signed = await makeSignedGrant();

  const created = await manager.createGrant(signed, async () => true);
  assert.ok(created.grantId.length > 0);
  assert.equal(created.downloadPath, `/grants/${created.grantId}/file`);

  const active = manager.getActiveGrant(created.grantId);
  assert.equal(active.payload.encryptedPdfCid, "bafklocaltestcid123");
});

test("AccessGrantManager rejects TTL exceeding 24 hours (86400s)", async () => {
  const manager = new AccessGrantManager(86400);
  const nowSec = Math.floor(Date.now() / 1000);
  const signed = await makeSignedGrant({
    issuedAt: nowSec,
    expiresAt: nowSec + 86401
  });

  await assert.rejects(
    async () => manager.createGrant(signed, async () => true),
    /exceeds maximum allowed/
  );
});

test("AccessGrantManager rejects already-expired grant", async () => {
  const manager = new AccessGrantManager(86400);
  const nowSec = Math.floor(Date.now() / 1000);
  const signed = await makeSignedGrant({
    issuedAt: nowSec - 7200,
    expiresAt: nowSec - 10
  });

  await assert.rejects(
    async () => manager.createGrant(signed, async () => true),
    /already expired/
  );
});

test("AccessGrantManager rejects forged signature from attacker", async () => {
  const manager = new AccessGrantManager(86400);
  const forged = await makeSignedGrant({}, ATTACKER_ACCOUNT);

  await assert.rejects(
    async () => manager.createGrant(forged, async () => true),
    /Invalid holder signature/
  );
});

test("AccessGrantManager rejects non-owner on-chain check", async () => {
  const manager = new AccessGrantManager(86400);
  const signed = await makeSignedGrant();

  await assert.rejects(
    async () => manager.createGrant(signed, async () => false),
    /does not own/
  );
});

test("AccessGrantManager rejects replayed nonce from the same holder", async () => {
  const manager = new AccessGrantManager(86400);
  const signed = await makeSignedGrant({ nonce: "unique-nonce-replay-test" });

  await manager.createGrant(signed, async () => true);
  await assert.rejects(
    async () => manager.createGrant(signed, async () => true),
    /Duplicate Access Grant nonce/
  );
});

test("IpfsPinStore local-dev-memory mode pins and retrieves ciphertext without Pinata JWT", async () => {
  const store = new IpfsPinStore(undefined, "https://gateway.pinata.cloud/ipfs");
  const envelope = {
    algorithm: "AES-256-GCM",
    ivBase64Url: "mock-iv",
    mimeType: "application/pdf",
    originalFileName: "diploma.pdf",
    ciphertextBase64Url: "mock-ciphertext"
  };

  const pinned = await store.pinJson(envelope, "test-diploma");
  assert.ok(pinned.cid.startsWith("bafklocal"));
  const fetched = await store.fetchJson(pinned.cid);
  assert.deepEqual(fetched, envelope);
});
