import { privateKeyToAccount } from "viem/accounts";
import {
  W3C_VC_CONTEXT_V1,
  createCompactQrPresentation,
  formatEthrDid,
  issueJwtVc,
  verifyPresentation4Steps
} from "../packages/ssi-core/dist/index.js";

const ITERATIONS = 30;
const TARGET_P95_MS = 5000;

const ISSUER = privateKeyToAccount(
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
);
const HOLDER = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"
);
const CONTRACT = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

function percentile(sorted, p) {
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function runLatencyBenchmark() {
  const vc = {
    "@context": [W3C_VC_CONTEXT_V1],
    id: "urn:uuid:latency-bench-1",
    type: ["VerifiableCredential", "AcademicCredential"],
    issuer: { id: formatEthrDid(80002, ISSUER.address), name: "Benchmark University" },
    issuanceDate: "2026-06-15T00:00:00Z",
    credentialSubject: {
      id: formatEthrDid(80002, HOLDER.address),
      studentId: "SV20220001",
      fullName: "Nguyen Van A",
      degreeTitle: "Bachelor of Engineering",
      major: "Computer Science",
      graduationYear: 2026,
      publicMetadataCid: "bafkreimeta1",
      encryptedPdfCid: "bafkreipdf1"
    },
    onChainRef: {
      chainId: 80002,
      contractAddress: CONTRACT,
      tokenId: "1",
      vcHash: "0x" + "00".repeat(32)
    }
  };

  const { jwt, vcHash } = await issueJwtVc(vc, (m) => ISSUER.signMessage({ message: m }));
  const qr = await createCompactQrPresentation(
    {
      chainId: 80002,
      contractAddress: CONTRACT,
      tokenId: "1",
      holderDid: vc.credentialSubject.id,
      nonce: "bench-nonce"
    },
    (m) => HOLDER.signMessage({ message: m })
  );

  const deps = {
    fetchOnChainSnapshot: async () => ({
      owner: HOLDER.address,
      vcHash,
      vcCid: "bafkreivc1",
      metadataCid: "bafkreimeta1",
      issuer: ISSUER.address,
      issuerActive: true,
      revocation: { isRevoked: false, revokedAt: 0, reasonHash: "0x" + "00".repeat(32) }
    }),
    resolveIssuerDidAuthorized: async () => true,
    fetchJwtVcByCid: async () => jwt,
    fetchPublicMetadataByCid: async () => ({
      schemaVersion: "1.0.0",
      studentFullName: "Nguyen Van A",
      degreeTitle: "Bachelor of Engineering",
      major: "Computer Science",
      graduationYear: 2026,
      institutionName: "Benchmark University",
      issuerDid: vc.issuer.id,
      issuedAt: vc.issuanceDate,
      encryptedPdfCid: "bafkreipdf1"
    })
  };

  const totals = [];
  let coldRunMs = 0;

  for (let i = 0; i < ITERATIONS; i += 1) {
    const start = performance.now();
    const res = await verifyPresentation4Steps(qr, deps);
    const elapsed = Number((performance.now() - start).toFixed(2));
    if (res.status !== "VALID") {
      throw new Error(`Iteration ${i + 1} failed with status ${res.status}`);
    }
    if (i === 0) coldRunMs = elapsed;
    totals.push(elapsed);
  }

  const warm = totals.slice(1).sort((a, b) => a - b);
  const allSorted = [...totals].sort((a, b) => a - b);
  const p50 = percentile(allSorted, 50);
  const p95 = percentile(allSorted, 95);
  const max = allSorted[allSorted.length - 1];
  const min = allSorted[0];

  console.log("=== ED-Blockchain 4-Step Verification Latency Benchmark (30 runs, same tokenId) ===");
  console.log(`Cold Run #1: ${coldRunMs} ms`);
  console.log(`Warm Runs #2-30 Median: ${percentile(warm, 50)} ms`);
  console.log(`All 30 Runs -> min: ${min} ms | p50: ${p50} ms | p95: ${p95} ms | max: ${max} ms`);
  console.log(`Target (< ${TARGET_P95_MS} ms): ${p95 < TARGET_P95_MS ? "PASS" : "FAIL"}`);

  if (p95 >= TARGET_P95_MS) {
    process.exit(1);
  }
}

runLatencyBenchmark().catch((err) => {
  console.error(err);
  process.exit(1);
});
