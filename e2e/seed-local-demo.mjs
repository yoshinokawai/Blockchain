import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry } from "viem/chains";
import {
  W3C_VC_CONTEXT_V1,
  createCompactQrPresentation,
  createOnChainVerifierDeps,
  formatEthrDid,
  issueJwtVc,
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
const CREDENTIAL_CONTRACT =
  process.env.NEXT_PUBLIC_CREDENTIAL_CONTRACT_ADDRESS ?? "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0";

const MINT_SINGLE_ABI = [
  {
    type: "function",
    name: "mintSingle",
    stateMutability: "nonpayable",
    inputs: [
      { name: "recipient", type: "address" },
      { name: "vcHash", type: "bytes32" },
      { name: "vcCid", type: "string" },
      { name: "metadataCid", type: "string" }
    ],
    outputs: [{ name: "tokenId", type: "uint256" }]
  }
];

const issuer = privateKeyToAccount(
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
);
const holder = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"
);

async function makeIssuerAuth() {
  const timestamp = Math.floor(Date.now() / 1000);
  const message = `ED-Blockchain Pinning Auth:${issuer.address.toLowerCase()}:${timestamp}`;
  const signature = await issuer.signMessage({ message });
  return {
    "content-type": "application/json",
    "x-issuer-address": issuer.address,
    "x-issuer-signature": signature,
    "x-issuer-timestamp": String(timestamp)
  };
}

async function main() {
  const publicClient = createPublicClient({ chain: foundry, transport: http(RPC_URL) });
  const walletClient = createWalletClient({
    account: issuer,
    chain: foundry,
    transport: http(RPC_URL)
  });

  const issuerDid = formatEthrDid(31337, issuer.address);
  const holderDid = formatEthrDid(31337, holder.address);
  const issuedAtIso = new Date().toISOString();

  // 1. Pin Public Metadata
  const metadata = {
    schemaVersion: "1.0.0",
    studentFullName: "Nguyen Van A",
    degreeTitle: "Bachelor of Science",
    major: "Computer Science",
    graduationYear: 2026,
    institutionName: "ED-Blockchain Demo University",
    issuerDid,
    issuedAt: issuedAtIso,
    encryptedPdfCid: "bafklocaldemoencryptedpdfplaceholder0000000000000000"
  };

  const metaRes = await fetch(`${PINNING_URL}/pin/metadata`, {
    method: "POST",
    headers: await makeIssuerAuth(),
    body: JSON.stringify(metadata)
  });
  if (!metaRes.ok) {
    throw new Error(`Failed to pin metadata: ${metaRes.status} ${await metaRes.text()}`);
  }
  const { cid: metadataCid } = await metaRes.json();

  // 2. Build & sign W3C JWT-VC
  const vc = {
    "@context": [W3C_VC_CONTEXT_V1],
    id: "urn:uuid:ed-demo-credential-token-1",
    type: ["VerifiableCredential", "AcademicCredential"],
    issuer: {
      id: issuerDid,
      name: "ED-Blockchain Demo University"
    },
    issuanceDate: issuedAtIso,
    credentialSubject: {
      id: holderDid,
      studentId: "SV20260001",
      fullName: "Nguyen Van A",
      degreeTitle: "Bachelor of Science",
      major: "Computer Science",
      classification: "Excellent",
      graduationYear: 2026,
      publicMetadataCid: metadataCid,
      encryptedPdfCid: metadata.encryptedPdfCid
    },
    onChainRef: {
      chainId: 31337,
      contractAddress: CREDENTIAL_CONTRACT,
      tokenId: "1",
      vcHash: "0x0000000000000000000000000000000000000000000000000000000000000000"
    }
  };

  const { jwt, vcHash } = await issueJwtVc(vc, (msg) => issuer.signMessage({ message: msg }));

  const vcRes = await fetch(`${PINNING_URL}/pin/vc`, {
    method: "POST",
    headers: await makeIssuerAuth(),
    body: JSON.stringify({ jwt })
  });
  if (!vcRes.ok) {
    throw new Error(`Failed to pin VC: ${vcRes.status} ${await vcRes.text()}`);
  }
  const { cid: vcCid } = await vcRes.json();

  // 3. Mint tokenId = 1 on-chain via AcademicCredential.mintSingle
  const txHash = await walletClient.writeContract({
    address: CREDENTIAL_CONTRACT,
    abi: MINT_SINGLE_ABI,
    functionName: "mintSingle",
    args: [holder.address, vcHash, vcCid, metadataCid]
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
  console.log("Seeded tokenId=1 on Anvil:", { txHash, status: receipt.status, vcCid, metadataCid });

  // 4. End-to-End 4-Step Verification against live Anvil + live pinning-service
  const qr = await createCompactQrPresentation(
    {
      chainId: 31337,
      contractAddress: CREDENTIAL_CONTRACT,
      tokenId: "1",
      holderDid,
      nonce: `e2e-${Date.now()}`
    },
    (msg) => holder.signMessage({ message: msg })
  );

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

  const verification = await verifyPresentation4Steps(qr, deps);
  console.log(
    "Live E2E Verification:",
    JSON.stringify(
      {
        status: verification.status,
        totalDurationMs: verification.totalDurationMs,
        steps: verification.steps
      },
      null,
      2
    )
  );

  if (verification.status !== "VALID") {
    throw new Error(`Expected VALID, got ${verification.status}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
