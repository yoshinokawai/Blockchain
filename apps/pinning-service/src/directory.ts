import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type {
  CompactQrPresentation,
  DidString,
  HexAddress,
  HexBytes32,
  InstitutionRecord,
  StudentDirectoryRecord
} from "@ed-blockchain/shared-types";
import { keccak256, toBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export interface InternalInstitution extends InstitutionRecord {
  readonly signatureCode: string;
  readonly privateKey: HexBytes32;
}

export interface InternalStudentRecord extends StudentDirectoryRecord {
  readonly holderPrivateKey: HexBytes32;
}

export interface DirectoryOnChainAdapter {
  readonly chainId: number;
  readonly credentialContractAddress: HexAddress;
  readonly registerUniversityOnChain: (uni: InternalInstitution) => Promise<void>;
  readonly issueCredentialOnChain: (params: {
    readonly institution: InternalInstitution;
    readonly studentId: string;
    readonly fullName: string;
    readonly degreeTitle: string;
    readonly major: string;
    readonly graduationYear: number;
    readonly holderAddress: HexAddress;
    readonly holderDid: DidString;
    readonly encryptedPdfCid: string;
  }) => Promise<{
    readonly tokenId: string;
    readonly vcCid: string;
    readonly metadataCid: string;
    readonly txHash?: HexBytes32;
  }>;
  readonly signCompactQr: (params: {
    readonly chainId: number;
    readonly contractAddress: HexAddress;
    readonly tokenId: string;
    readonly holderDid: DidString;
    readonly holderPrivateKey: HexBytes32;
  }) => Promise<CompactQrPresentation>;
}

export function validateSignatureCode(raw: string): {
  readonly valid: boolean;
  readonly normalized: string;
  readonly reason?: string;
} {
  const normalized = raw.trim().toLowerCase();
  if (normalized.length < 4 || normalized.length > 16) {
    return {
      valid: false,
      normalized,
      reason: "Mã chữ ký trường phải dài từ 4 đến 16 ký tự (chữ và số)."
    };
  }
  if (!/^[a-z0-9]+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: "Mã chữ ký trường chỉ được chứa chữ cái không dấu (a-z) và chữ số (0-9)."
    };
  }
  const letters = (normalized.match(/[a-z]/g) ?? []).length;
  const digits = (normalized.match(/[0-9]/g) ?? []).length;
  if (letters < 2 || digits < 2) {
    return {
      valid: false,
      normalized,
      reason: "Mã chữ ký trường phải có ít nhất 2 chữ cái và 2 chữ số (ví dụ: a1b1)."
    };
  }
  return { valid: true, normalized };
}

function formatLocalDid(chainId: number, address: HexAddress): DidString {
  const network = chainId === 80002 ? "amoy" : "anvil";
  return `did:ethr:${network}:${address.toLowerCase()}` as DidString;
}

function normalizeVietnameseSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .trim();
}

const DEFAULT_ANVIL_UNIVERSITIES: ReadonlyArray<{
  readonly id: string;
  readonly name: string;
  readonly signatureCode: string;
  readonly privateKey: HexBytes32;
}> = [
  {
    id: "uni-1",
    name: "Đại học Bách khoa Hà Nội",
    signatureCode: "bk24",
    privateKey: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
  },
  {
    id: "uni-2",
    name: "Đại học Công nghệ – ĐHQGHN",
    signatureCode: "cn26",
    privateKey: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"
  },
  {
    id: "uni-3",
    name: "Đại học Kinh tế Quốc dân",
    signatureCode: "kt25",
    privateKey: "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a"
  },
  {
    id: "uni-4",
    name: "Đại học FPT",
    signatureCode: "fp27",
    privateKey: "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6"
  }
];

export class DirectoryManager {
  private readonly institutionsById = new Map<string, InternalInstitution>();
  private readonly usedSignatureCodes = new Set<string>();
  private readonly students = new Map<string, InternalStudentRecord>(); // tokenId -> student
  private readonly studentIds = new Set<string>();
  private readonly chainId: number;
  private readonly adapter?: DirectoryOnChainAdapter;
  private readonly persistFilePath?: string;
  private nextFallbackTokenId = 1;
  private nextUniNumber = 5;

  constructor(
    chainId: number,
    adapter?: DirectoryOnChainAdapter,
    persistFilePath?: string
  ) {
    this.chainId = chainId;
    this.adapter = adapter;
    this.persistFilePath = persistFilePath;

    if (!this.loadFromDisk()) {
      for (const def of DEFAULT_ANVIL_UNIVERSITIES) {
        const account = privateKeyToAccount(def.privateKey);
        const addr = account.address as HexAddress;
        this.institutionsById.set(def.id, {
          id: def.id,
          name: def.name,
          hasSignatureCode: true,
          signatureCode: def.signatureCode,
          issuerAddress: addr,
          did: formatLocalDid(chainId, addr),
          isActive: true,
          studentCount: 0,
          privateKey: def.privateKey
        });
        this.usedSignatureCodes.add(def.signatureCode);
      }
      this.saveToDisk();
    }
  }

  private loadFromDisk(): boolean {
    if (!this.persistFilePath || !existsSync(this.persistFilePath)) return false;
    try {
      const raw = readFileSync(this.persistFilePath, "utf8");
      const parsed = JSON.parse(raw) as {
        nextUniNumber?: number;
        nextFallbackTokenId?: number;
        institutions?: InternalInstitution[];
        students?: InternalStudentRecord[];
      };
      if (!Array.isArray(parsed.institutions) || parsed.institutions.length === 0) {
        return false;
      }
      for (const inst of parsed.institutions) {
        this.institutionsById.set(inst.id, inst);
        this.usedSignatureCodes.add(inst.signatureCode);
      }
      if (Array.isArray(parsed.students)) {
        for (const stu of parsed.students) {
          this.students.set(stu.tokenId, stu);
          this.studentIds.add(stu.studentId);
        }
      }
      this.nextUniNumber = parsed.nextUniNumber ?? this.institutionsById.size + 1;
      this.nextFallbackTokenId = parsed.nextFallbackTokenId ?? this.students.size + 1;
      return true;
    } catch (err) {
      console.warn("Failed to load local directory store snapshot:", err);
      return false;
    }
  }

  private saveToDisk(): void {
    if (!this.persistFilePath) return;
    mkdirSync(dirname(this.persistFilePath), { recursive: true });
    const snapshot = {
      nextUniNumber: this.nextUniNumber,
      nextFallbackTokenId: this.nextFallbackTokenId,
      institutions: Array.from(this.institutionsById.values()),
      students: Array.from(this.students.values())
    };
    const tmpPath = `${this.persistFilePath}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), "utf8");
    renameSync(tmpPath, this.persistFilePath);
  }

  /**
   * Public directory listing — NEVER exposes secret `signatureCode` or `privateKey`.
   */
  listInstitutions(): InstitutionRecord[] {
    return Array.from(this.institutionsById.values()).map((uni) => ({
      id: uni.id,
      name: uni.name,
      hasSignatureCode: true,
      issuerAddress: uni.issuerAddress,
      did: uni.did,
      isActive: uni.isActive,
      studentCount: this.countStudentsByInstitution(uni.id)
    }));
  }

  getNextSuggestedStudentId(): string {
    let candidate = 1000;
    for (const existing of this.studentIds) {
      const num = Number(existing);
      if (Number.isInteger(num) && num >= candidate) {
        candidate = num + 1;
      }
    }
    return String(candidate);
  }

  async addInstitution(input: {
    readonly name: string;
    readonly signatureCode: string;
  }): Promise<InstitutionRecord> {
    const cleanName = input.name.trim();
    if (cleanName.length < 2) {
      throw new Error("Tên trường đại học phải có ít nhất 2 ký tự.");
    }

    const codeCheck = validateSignatureCode(input.signatureCode);
    if (!codeCheck.valid) {
      throw new Error(codeCheck.reason ?? "Mã chữ ký trường không hợp lệ.");
    }

    if (this.usedSignatureCodes.has(codeCheck.normalized)) {
      throw new Error("Mã chữ ký này đã được sử dụng bởi một trường khác. Vui lòng chọn mã duy nhất.");
    }

    const id = `uni-${this.nextUniNumber++}`;
    const privateKey = keccak256(
      toBytes(`ed-blockchain-university:${id}:${codeCheck.normalized}:${Date.now()}`)
    ) as HexBytes32;
    const account = privateKeyToAccount(privateKey);
    const addr = account.address as HexAddress;

    const record: InternalInstitution = {
      id,
      name: cleanName,
      hasSignatureCode: true,
      signatureCode: codeCheck.normalized,
      issuerAddress: addr,
      did: formatLocalDid(this.chainId, addr),
      isActive: true,
      studentCount: 0,
      privateKey
    };

    if (this.adapter) {
      await this.adapter.registerUniversityOnChain(record);
    }

    this.institutionsById.set(record.id, record);
    this.usedSignatureCodes.add(record.signatureCode);
    this.saveToDisk();
    return {
      id: record.id,
      name: record.name,
      hasSignatureCode: true,
      issuerAddress: record.issuerAddress,
      did: record.did,
      isActive: record.isActive,
      studentCount: 0
    };
  }

  async issueStudentCredential(input: {
    readonly institutionId: string;
    readonly confirmSignatureCode: string;
    readonly studentId?: string;
    readonly fullName: string;
    readonly degreeTitle?: string;
    readonly major: string;
    readonly graduationYear: number;
    readonly encryptedPdfCid?: string;
  }): Promise<StudentDirectoryRecord> {
    const institution = this.institutionsById.get(input.institutionId.trim().toLowerCase());
    if (!institution) {
      throw new Error("Không tìm thấy trường đại học đã chọn.");
    }

    const normalizedConfirm = input.confirmSignatureCode.trim().toLowerCase();
    if (normalizedConfirm !== institution.signatureCode) {
      throw new Error(
        "Mã chữ ký bảo mật không chính xác! Vui lòng kiểm tra lại mã chữ ký riêng của trường."
      );
    }

    const cleanName = input.fullName.trim();
    if (cleanName.length < 2) {
      throw new Error("Vui lòng nhập họ và tên sinh viên hợp lệ.");
    }

    const cleanMajor = input.major.trim();
    if (cleanMajor.length < 2) {
      throw new Error("Vui lòng nhập chuyên ngành đào tạo.");
    }

    const studentId = (input.studentId?.trim() || this.getNextSuggestedStudentId()).trim();
    if (this.studentIds.has(studentId)) {
      throw new Error(`Mã sinh viên "${studentId}" đã tồn tại trong hệ thống.`);
    }

    const holderPrivateKey = keccak256(
      toBytes(`ed-blockchain-student:${studentId}:${institution.id}`)
    ) as HexBytes32;
    const holderAccount = privateKeyToAccount(holderPrivateKey);
    const holderAddress = holderAccount.address as HexAddress;
    const holderDid = formatLocalDid(this.chainId, holderAddress);
    const degreeTitle = input.degreeTitle?.trim() || "Cử nhân Đại học";
    const encryptedPdfCid =
      input.encryptedPdfCid?.trim() || `bafklocalpdf${studentId}${institution.id}`;

    let tokenId: string;
    let vcCid: string;
    let metadataCid: string;
    let txHash: HexBytes32 | undefined;

    if (this.adapter) {
      const issued = await this.adapter.issueCredentialOnChain({
        institution,
        studentId,
        fullName: cleanName,
        degreeTitle,
        major: cleanMajor,
        graduationYear: input.graduationYear,
        holderAddress,
        holderDid,
        encryptedPdfCid
      });
      tokenId = issued.tokenId;
      vcCid = issued.vcCid;
      metadataCid = issued.metadataCid;
      txHash = issued.txHash;
    } else {
      tokenId = String(this.nextFallbackTokenId++);
      vcCid = `bafklocalvc${tokenId}`;
      metadataCid = `bafklocalmeta${tokenId}`;
    }

    const record: InternalStudentRecord = {
      tokenId,
      studentId,
      fullName: cleanName,
      degreeTitle,
      major: cleanMajor,
      graduationYear: input.graduationYear,
      institutionId: institution.id,
      institutionName: institution.name,
      issuerAddress: institution.issuerAddress,
      holderAddress,
      holderDid,
      vcCid,
      metadataCid,
      txHash,
      holderPrivateKey
    };

    this.students.set(tokenId, record);
    this.studentIds.add(studentId);
    this.saveToDisk();
    return this.toPublicStudent(record);
  }

  listStudents(filter?: {
    readonly institutionId?: string;
    readonly query?: string;
  }): StudentDirectoryRecord[] {
    const instFilter = filter?.institutionId?.trim().toLowerCase();
    const rawQuery = filter?.query?.trim() ?? "";
    const normQuery = normalizeVietnameseSearch(rawQuery);

    return Array.from(this.students.values())
      .filter((s) => {
        if (instFilter && instFilter !== "all" && s.institutionId !== instFilter) {
          return false;
        }
        if (normQuery) {
          const haystack = `${normalizeVietnameseSearch(s.fullName)} ${s.studentId.toLowerCase()} ${normalizeVietnameseSearch(s.major)}`;
          return haystack.includes(normQuery);
        }
        return true;
      })
      .sort((a, b) => Number(a.studentId) - Number(b.studentId))
      .map((s) => this.toPublicStudent(s));
  }

  async createStudentQr(tokenId: string): Promise<{
    readonly qr: CompactQrPresentation;
    readonly serialized: string;
    readonly student: StudentDirectoryRecord;
  }> {
    const student = this.students.get(tokenId);
    if (!student) {
      throw new Error(`Không tìm thấy sinh viên ứng với Token #${tokenId}.`);
    }
    if (!this.adapter) {
      throw new Error("On-chain QR signing adapter is not configured");
    }

    const qr = await this.adapter.signCompactQr({
      chainId: this.chainId,
      contractAddress: this.adapter.credentialContractAddress,
      tokenId: student.tokenId,
      holderDid: student.holderDid,
      holderPrivateKey: student.holderPrivateKey
    });

    return {
      qr,
      serialized: JSON.stringify(qr),
      student: this.toPublicStudent(student)
    };
  }

  private countStudentsByInstitution(institutionId: string): number {
    let count = 0;
    for (const s of this.students.values()) {
      if (s.institutionId === institutionId) count += 1;
    }
    return count;
  }

  private toPublicStudent(s: InternalStudentRecord): StudentDirectoryRecord {
    return {
      tokenId: s.tokenId,
      studentId: s.studentId,
      fullName: s.fullName,
      degreeTitle: s.degreeTitle,
      major: s.major,
      graduationYear: s.graduationYear,
      institutionId: s.institutionId,
      institutionName: s.institutionName,
      issuerAddress: s.issuerAddress,
      holderAddress: s.holderAddress,
      holderDid: s.holderDid,
      vcCid: s.vcCid,
      metadataCid: s.metadataCid,
      txHash: s.txHash
    };
  }
}
