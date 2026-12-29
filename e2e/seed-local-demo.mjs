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

// Institution IDs & local dev keys (reference: INSTITUTION_KEYS_README.md)
const DEMO_STUDENTS = [
  // ĐH Bách khoa Hà Nội (uni-1) — 3 sinh viên
  {
    institutionId: "uni-1",
    confirmSignatureCode: "bk24",
    studentId: "1000",
    fullName: "Nguyễn Minh An",
    degreeTitle: "Kỹ sư Đại học",
    major: "Khoa học Máy tính",
    graduationYear: 2026
  },
  {
    institutionId: "uni-1",
    confirmSignatureCode: "bk24",
    studentId: "1001",
    fullName: "Trần Thị Bảo Ngọc",
    degreeTitle: "Kỹ sư Đại học",
    major: "Kỹ thuật Phần mềm",
    graduationYear: 2026
  },
  {
    institutionId: "uni-1",
    confirmSignatureCode: "bk24",
    studentId: "1002",
    fullName: "Lê Hoàng Phúc",
    degreeTitle: "Kỹ sư Đại học",
    major: "An toàn Thông tin",
    graduationYear: 2025
  },
  // ĐH Công nghệ – ĐHQGHN (uni-2) — 3 sinh viên
  {
    institutionId: "uni-2",
    confirmSignatureCode: "cn26",
    studentId: "1003",
    fullName: "Phạm Quốc Huy",
    degreeTitle: "Cử nhân Đại học",
    major: "Trí tuệ Nhân tạo",
    graduationYear: 2026
  },
  {
    institutionId: "uni-2",
    confirmSignatureCode: "cn26",
    studentId: "1004",
    fullName: "Vũ Thu Hà",
    degreeTitle: "Cử nhân Đại học",
    major: "Hệ thống Thông tin",
    graduationYear: 2026
  },
  {
    institutionId: "uni-2",
    confirmSignatureCode: "cn26",
    studentId: "1005",
    fullName: "Đỗ Quang Khải",
    degreeTitle: "Cử nhân Đại học",
    major: "Mạng Máy tính",
    graduationYear: 2025
  },
  // ĐH Kinh tế Quốc dân (uni-3) — 2 sinh viên
  {
    institutionId: "uni-3",
    confirmSignatureCode: "kt25",
    studentId: "1006",
    fullName: "Bùi Lan Anh",
    degreeTitle: "Cử nhân Đại học",
    major: "Công nghệ Tài chính",
    graduationYear: 2026
  },
  {
    institutionId: "uni-3",
    confirmSignatureCode: "kt25",
    studentId: "1007",
    fullName: "Hoàng Đức Mạnh",
    degreeTitle: "Cử nhân Đại học",
    major: "Phân tích Dữ liệu Kinh doanh",
    graduationYear: 2025
  },
  // ĐH FPT (uni-4) — 2 sinh viên
  {
    institutionId: "uni-4",
    confirmSignatureCode: "fp27",
    studentId: "1008",
    fullName: "Ngô Gia Hân",
    degreeTitle: "Cử nhân Đại học",
    major: "Kỹ thuật Phần mềm",
    graduationYear: 2026
  },
  {
    institutionId: "uni-4",
    confirmSignatureCode: "fp27",
    studentId: "1009",
    fullName: "Đặng Tuấn Kiệt",
    degreeTitle: "Cử nhân Đại học",
    major: "An ninh Mạng",
    graduationYear: 2026
  }
];

async function main() {
  const existingRes = await fetch(`${PINNING_URL}/directory/students`);
  const existingData = existingRes.ok ? await existingRes.json() : { students: [] };
  const existingByStudentId = new Map(existingData.students.map((s) => [s.studentId, s]));

  const issued = [];

  for (const stu of DEMO_STUDENTS) {
    const already = existingByStudentId.get(stu.studentId);
    if (already) {
      issued.push(already);
      console.log(
        `Already persisted Token #${already.tokenId} | MSSV ${already.studentId} | ${already.fullName} | ${already.institutionName}`
      );
      continue;
    }

    const res = await fetch(`${PINNING_URL}/directory/issue`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(stu)
    });
    const body = await res.json();
    if (!res.ok) {
      throw new Error(`Failed to seed student ${stu.studentId}: ${res.status} ${body.error ?? ""}`);
    }
    issued.push(body);
    console.log(
      `Seeded Token #${body.tokenId} | MSSV ${body.studentId} | ${body.fullName} | ${body.institutionName}`
    );
  }

  // Verify one credential per university end-to-end against live Anvil + pinning-service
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

  for (const sample of [issued[0], issued[3], issued[6], issued[8]]) {
    const qrRes = await fetch(`${PINNING_URL}/directory/students/${sample.tokenId}/qr`, {
      method: "POST"
    });
    const qrBody = await qrRes.json();
    if (!qrRes.ok) {
      throw new Error(`Failed to generate QR for Token #${sample.tokenId}: ${qrBody.error}`);
    }
    const qr = parseCompactQr(qrBody.serialized);
    const verification = await verifyPresentation4Steps(qr, deps);
    console.log(
      `Verified Token #${sample.tokenId} (${sample.institutionName} / MSSV ${sample.studentId}) -> ${verification.status} in ${verification.totalDurationMs} ms`
    );
    if (verification.status !== "VALID") {
      throw new Error(
        `Verification failed for Token #${sample.tokenId}: ${JSON.stringify(verification.steps)}`
      );
    }
  }

  console.log(`\nSuccessfully seeded ${issued.length} students across 4 universities and verified all 4 issuers!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
