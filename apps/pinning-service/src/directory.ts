import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type {
  CompactQrPresentation,
  DidString,
  HexAddress,
  HexBytes32,
  InstitutionRecord,
  StudentDirectoryRecord,
  StudentSmartAccountInfo
} from "@ed-blockchain/shared-types";
import { keccak256, toBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export interface InternalInstitution extends InstitutionRecord {
  readonly signatureCode: string;
  readonly privateKey: HexBytes32;
}

export interface InternalStudentRecord extends StudentDirectoryRecord {
  readonly holderPrivateKey: HexBytes32;
  readonly guardianPrivateKeys?: readonly HexBytes32[];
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
  readonly revokeCredentialOnChain?: (params: {
    readonly institution: InternalInstitution;
    readonly tokenId: string;
    readonly reasonHash: HexBytes32;
  }) => Promise<{ readonly txHash: HexBytes32 }>;
  readonly reissueCredentialOnChain?: (params: {
    readonly institution: InternalInstitution;
    readonly oldTokenId: string;
    readonly newHolderAddress: HexAddress;
    readonly newHolderDid: DidString;
    readonly student: InternalStudentRecord;
    readonly reasonHash: HexBytes32;
  }) => Promise<{
    readonly newTokenId: string;
    readonly vcCid: string;
    readonly metadataCid: string;
    readonly txHash: HexBytes32;
  }>;
  readonly deploySocialRecoveryAccountOnChain?: (params: {
    readonly initialOwner: HexAddress;
    readonly guardianAddresses: readonly HexAddress[];
    readonly guardianPrivateKeys: readonly HexBytes32[];
    readonly threshold: number;
    readonly recoveryDelay: number;
    readonly salt: HexBytes32;
  }) => Promise<{ readonly accountAddress: HexAddress; readonly txHash: HexBytes32 }>;
  readonly executeSocialRecoveryOnChain?: (params: {
    readonly accountAddress: HexAddress;
    readonly newOwner: HexAddress;
    readonly guardian1PrivateKey: HexBytes32;
    readonly guardian2PrivateKey: HexBytes32;
  }) => Promise<{
    readonly recoveryId: string;
    readonly initiateTxHash: HexBytes32;
    readonly approveTxHash: HexBytes32;
    readonly executeTxHash: HexBytes32;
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

const GUARDIAN_LABELS = ["Gia đình (Guardian #1)", "Bạn bè (Guardian #2)", "Thiết bị dự phòng (Guardian #3)"] as const;

export class DirectoryManager {
  private readonly institutionsById = new Map<string, InternalInstitution>();
  private readonly usedSignatureCodes = new Set<string>();
  private readonly students = new Map<string, InternalStudentRecord>(); // tokenId -> student
  private readonly activeStudentIds = new Set<string>();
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
          if ((stu.status ?? "ACTIVE") === "ACTIVE") {
            this.activeStudentIds.add(stu.studentId);
          }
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
    for (const s of this.students.values()) {
      const num = Number(s.studentId);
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
    const institution = this.assertValidInstitutionAuth(
      input.institutionId,
      input.confirmSignatureCode
    );

    const cleanName = input.fullName.trim();
    if (cleanName.length < 2) {
      throw new Error("Vui lòng nhập họ và tên sinh viên hợp lệ.");
    }

    const cleanMajor = input.major.trim();
    if (cleanMajor.length < 2) {
      throw new Error("Vui lòng nhập chuyên ngành đào tạo.");
    }

    const studentId = (input.studentId?.trim() || this.getNextSuggestedStudentId()).trim();
    if (this.activeStudentIds.has(studentId)) {
      throw new Error(`Mã sinh viên "${studentId}" đã có bằng cấp đang hiệu lực trong hệ thống.`);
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
      status: "ACTIVE",
      walletType: "EOA",
      holderPrivateKey
    };

    this.students.set(tokenId, record);
    this.activeStudentIds.add(studentId);
    this.saveToDisk();
    return this.toPublicStudent(record);
  }

  /**
   * Revoke an active credential on-chain without burning it (preserves audit trail).
   */
  async revokeStudentCredential(input: {
    readonly tokenId: string;
    readonly confirmSignatureCode: string;
    readonly reason?: string;
  }): Promise<{ readonly student: StudentDirectoryRecord; readonly txHash?: HexBytes32 }> {
    const current = this.students.get(input.tokenId);
    if (!current) {
      throw new Error(`Không tìm thấy bằng cấp Token #${input.tokenId}.`);
    }
    if ((current.status ?? "ACTIVE") === "REVOKED") {
      throw new Error(`Token #${input.tokenId} đã bị thu hồi trước đó.`);
    }

    const institution = this.assertValidInstitutionAuth(
      current.institutionId,
      input.confirmSignatureCode
    );
    const reasonText = input.reason?.trim() || "REVOKED_BY_ISSUER";
    const reasonHash = keccak256(toBytes(reasonText)) as HexBytes32;

    let txHash: HexBytes32 | undefined;
    if (this.adapter?.revokeCredentialOnChain) {
      const res = await this.adapter.revokeCredentialOnChain({
        institution,
        tokenId: current.tokenId,
        reasonHash
      });
      txHash = res.txHash;
    }

    const updated: InternalStudentRecord = {
      ...current,
      status: "REVOKED",
      revokedReason: reasonText
    };
    this.students.set(current.tokenId, updated);
    this.activeStudentIds.delete(current.studentId);
    this.saveToDisk();

    return { student: this.toPublicStudent(updated), txHash };
  }

  /**
   * Atomically revoke an old credential (lost EOA wallet) and issue a new Soulbound NFT
   * to a fresh wallet in a single on-chain `reissue()` transaction.
   */
  async reissueStudentCredential(input: {
    readonly tokenId: string;
    readonly confirmSignatureCode: string;
    readonly reason?: string;
  }): Promise<{
    readonly oldStudent: StudentDirectoryRecord;
    readonly newStudent: StudentDirectoryRecord;
    readonly txHash?: HexBytes32;
  }> {
    const oldStudent = this.students.get(input.tokenId);
    if (!oldStudent) {
      throw new Error(`Không tìm thấy bằng cấp Token #${input.tokenId}.`);
    }
    if ((oldStudent.status ?? "ACTIVE") === "REVOKED") {
      throw new Error(`Token #${input.tokenId} đã bị thu hồi, không thể cấp lại.`);
    }

    const institution = this.assertValidInstitutionAuth(
      oldStudent.institutionId,
      input.confirmSignatureCode
    );
    const reasonText = input.reason?.trim() || "LOST_WALLET_REISSUANCE";
    const reasonHash = keccak256(toBytes(reasonText)) as HexBytes32;

    const newHolderPrivateKey = keccak256(
      toBytes(`ed-blockchain-reissue:${oldStudent.studentId}:${oldStudent.tokenId}:${Date.now()}`)
    ) as HexBytes32;
    const newHolderAccount = privateKeyToAccount(newHolderPrivateKey);
    const newHolderAddress = newHolderAccount.address as HexAddress;
    const newHolderDid = formatLocalDid(this.chainId, newHolderAddress);

    let newTokenId: string;
    let vcCid: string;
    let metadataCid: string;
    let txHash: HexBytes32 | undefined;

    if (this.adapter?.reissueCredentialOnChain) {
      const res = await this.adapter.reissueCredentialOnChain({
        institution,
        oldTokenId: oldStudent.tokenId,
        newHolderAddress,
        newHolderDid,
        student: oldStudent,
        reasonHash
      });
      newTokenId = res.newTokenId;
      vcCid = res.vcCid;
      metadataCid = res.metadataCid;
      txHash = res.txHash;
    } else {
      newTokenId = String(this.nextFallbackTokenId++);
      vcCid = `bafklocalvc${newTokenId}`;
      metadataCid = `bafklocalmeta${newTokenId}`;
    }

    const revokedOld: InternalStudentRecord = {
      ...oldStudent,
      status: "REVOKED",
      revokedReason: reasonText,
      reissuedToTokenId: newTokenId
    };
    const issuedNew: InternalStudentRecord = {
      ...oldStudent,
      tokenId: newTokenId,
      holderAddress: newHolderAddress,
      holderDid: newHolderDid,
      vcCid,
      metadataCid,
      txHash,
      status: "ACTIVE",
      revokedReason: undefined,
      reissuedToTokenId: undefined,
      reissuedFromTokenId: oldStudent.tokenId,
      walletType: "EOA",
      smartAccount: undefined,
      holderPrivateKey: newHolderPrivateKey,
      guardianPrivateKeys: undefined
    };

    this.students.set(oldStudent.tokenId, revokedOld);
    this.students.set(newTokenId, issuedNew);
    this.activeStudentIds.add(oldStudent.studentId);
    this.saveToDisk();

    return {
      oldStudent: this.toPublicStudent(revokedOld),
      newStudent: this.toPublicStudent(issuedNew),
      txHash
    };
  }

  /**
   * Upgrade an EOA student credential to an ERC-4337 Social Recovery Smart Account (2-of-3 guardians)
   * by deploying `SocialRecoveryAccount` via Factory and atomically re-issuing the SBT to that Smart Account.
   */
  async enableSmartAccountForStudent(input: {
    readonly tokenId: string;
  }): Promise<{
    readonly oldStudent: StudentDirectoryRecord;
    readonly newStudent: StudentDirectoryRecord;
    readonly accountTxHash?: HexBytes32;
    readonly reissueTxHash?: HexBytes32;
  }> {
    const oldStudent = this.students.get(input.tokenId);
    if (!oldStudent) {
      throw new Error(`Không tìm thấy bằng cấp Token #${input.tokenId}.`);
    }
    if ((oldStudent.status ?? "ACTIVE") === "REVOKED") {
      throw new Error(`Token #${input.tokenId} đã bị thu hồi.`);
    }
    if (oldStudent.walletType === "ERC4337_SMART_ACCOUNT") {
      throw new Error(`Sinh viên ${oldStudent.fullName} đã sử dụng Ví Smart Account (ERC-4337).`);
    }

    const institution = this.institutionsById.get(oldStudent.institutionId);
    if (!institution) {
      throw new Error("Không tìm thấy trường phát hành gốc.");
    }

    // Generate initial Smart Account owner key + 3 guardian keys (2-of-3 threshold)
    const ownerPrivateKey = keccak256(
      toBytes(`ed-aa-owner:${oldStudent.studentId}:${Date.now()}`)
    ) as HexBytes32;
    const ownerAddress = privateKeyToAccount(ownerPrivateKey).address as HexAddress;

    const guardianPrivateKeys = [0, 1, 2].map(
      (idx) =>
        keccak256(
          toBytes(`ed-aa-guardian:${oldStudent.studentId}:${idx}:${Date.now()}`)
        ) as HexBytes32
    );
    const guardianAddresses = guardianPrivateKeys.map(
      (pk) => privateKeyToAccount(pk).address as HexAddress
    );
    const salt = keccak256(toBytes(`ed-aa-salt:${oldStudent.studentId}:${Date.now()}`)) as HexBytes32;

    let accountAddress: HexAddress = ownerAddress;
    let accountTxHash: HexBytes32 | undefined;

    if (this.adapter?.deploySocialRecoveryAccountOnChain) {
      const deployed = await this.adapter.deploySocialRecoveryAccountOnChain({
        initialOwner: ownerAddress,
        guardianAddresses,
        guardianPrivateKeys,
        threshold: 2,
        recoveryDelay: 0, // Instant demo recovery on local Anvil (24h timelock tested in Foundry)
        salt
      });
      accountAddress = deployed.accountAddress;
      accountTxHash = deployed.txHash;
    }

    const newHolderDid = formatLocalDid(this.chainId, accountAddress);
    const reasonText = "UPGRADE_TO_ERC4337_SMART_ACCOUNT";
    const reasonHash = keccak256(toBytes(reasonText)) as HexBytes32;

    let newTokenId: string;
    let vcCid: string;
    let metadataCid: string;
    let reissueTxHash: HexBytes32 | undefined;

    if (this.adapter?.reissueCredentialOnChain) {
      const res = await this.adapter.reissueCredentialOnChain({
        institution,
        oldTokenId: oldStudent.tokenId,
        newHolderAddress: accountAddress,
        newHolderDid,
        student: oldStudent,
        reasonHash
      });
      newTokenId = res.newTokenId;
      vcCid = res.vcCid;
      metadataCid = res.metadataCid;
      reissueTxHash = res.txHash;
    } else {
      newTokenId = String(this.nextFallbackTokenId++);
      vcCid = `bafklocalvc${newTokenId}`;
      metadataCid = `bafklocalmeta${newTokenId}`;
    }

    const smartAccount: StudentSmartAccountInfo = {
      accountAddress,
      ownerAddress,
      guardians: guardianAddresses.map((address, i) => ({
        label: GUARDIAN_LABELS[i] ?? `Guardian #${i + 1}`,
        address
      })),
      threshold: 2,
      recoveryCount: 0
    };

    const revokedOld: InternalStudentRecord = {
      ...oldStudent,
      status: "REVOKED",
      revokedReason: reasonText,
      reissuedToTokenId: newTokenId
    };
    const upgradedNew: InternalStudentRecord = {
      ...oldStudent,
      tokenId: newTokenId,
      holderAddress: accountAddress,
      holderDid: newHolderDid,
      vcCid,
      metadataCid,
      txHash: reissueTxHash,
      status: "ACTIVE",
      revokedReason: undefined,
      reissuedToTokenId: undefined,
      reissuedFromTokenId: oldStudent.tokenId,
      walletType: "ERC4337_SMART_ACCOUNT",
      smartAccount,
      holderPrivateKey: ownerPrivateKey,
      guardianPrivateKeys
    };

    this.students.set(oldStudent.tokenId, revokedOld);
    this.students.set(newTokenId, upgradedNew);
    this.activeStudentIds.add(oldStudent.studentId);
    this.saveToDisk();

    return {
      oldStudent: this.toPublicStudent(revokedOld),
      newStudent: this.toPublicStudent(upgradedNew),
      accountTxHash,
      reissueTxHash
    };
  }

  /**
   * Simulate lost owner key recovery via 2-of-3 Guardians on `SocialRecoveryAccount`.
   * Rotates `owner` on-chain WITHOUT changing the Smart Account address and WITHOUT
   * revoking or re-issuing the Soulbound NFT (`tokenId` remains identical!).
   */
  async executeSocialRecoveryForStudent(input: {
    readonly tokenId: string;
  }): Promise<{
    readonly student: StudentDirectoryRecord;
    readonly previousOwner: HexAddress;
    readonly newOwner: HexAddress;
    readonly recoveryId?: string;
    readonly txHashes?: {
      readonly initiate: HexBytes32;
      readonly approve: HexBytes32;
      readonly execute: HexBytes32;
    };
  }> {
    const current = this.students.get(input.tokenId);
    if (!current) {
      throw new Error(`Không tìm thấy bằng cấp Token #${input.tokenId}.`);
    }
    if ((current.status ?? "ACTIVE") === "REVOKED") {
      throw new Error(`Token #${input.tokenId} đã bị thu hồi.`);
    }
    if (
      current.walletType !== "ERC4337_SMART_ACCOUNT" ||
      !current.smartAccount ||
      !current.guardianPrivateKeys ||
      current.guardianPrivateKeys.length < 2
    ) {
      throw new Error("Sinh viên này chưa nâng cấp lên Ví Smart Account (ERC-4337).");
    }

    const previousOwner = current.smartAccount.ownerAddress;
    const newOwnerPrivateKey = keccak256(
      toBytes(`ed-aa-recovered-owner:${current.studentId}:${current.smartAccount.recoveryCount + 1}:${Date.now()}`)
    ) as HexBytes32;
    const newOwner = privateKeyToAccount(newOwnerPrivateKey).address as HexAddress;

    let recoveryId: string | undefined;
    let txHashes:
      | { readonly initiate: HexBytes32; readonly approve: HexBytes32; readonly execute: HexBytes32 }
      | undefined;

    if (this.adapter?.executeSocialRecoveryOnChain) {
      const res = await this.adapter.executeSocialRecoveryOnChain({
        accountAddress: current.smartAccount.accountAddress,
        newOwner,
        guardian1PrivateKey: current.guardianPrivateKeys[0]!,
        guardian2PrivateKey: current.guardianPrivateKeys[1]!
      });
      recoveryId = res.recoveryId;
      txHashes = {
        initiate: res.initiateTxHash,
        approve: res.approveTxHash,
        execute: res.executeTxHash
      };
    }

    const updated: InternalStudentRecord = {
      ...current,
      holderPrivateKey: newOwnerPrivateKey,
      smartAccount: {
        ...current.smartAccount,
        ownerAddress: newOwner,
        recoveryCount: current.smartAccount.recoveryCount + 1
      }
    };
    this.students.set(current.tokenId, updated);
    this.saveToDisk();

    return {
      student: this.toPublicStudent(updated),
      previousOwner,
      newOwner,
      recoveryId,
      txHashes
    };
  }

  listStudents(filter?: {
    readonly institutionId?: string;
    readonly query?: string;
    readonly includeRevoked?: boolean;
  }): StudentDirectoryRecord[] {
    const instFilter = filter?.institutionId?.trim().toLowerCase();
    const rawQuery = filter?.query?.trim() ?? "";
    const normQuery = normalizeVietnameseSearch(rawQuery);
    const includeRevoked = Boolean(filter?.includeRevoked);

    return Array.from(this.students.values())
      .filter((s) => {
        if (!includeRevoked && (s.status ?? "ACTIVE") === "REVOKED") {
          return false;
        }
        if (instFilter && instFilter !== "all" && s.institutionId !== instFilter) {
          return false;
        }
        if (normQuery) {
          const haystack = `${normalizeVietnameseSearch(s.fullName)} ${s.studentId.toLowerCase()} ${normalizeVietnameseSearch(s.major)}`;
          return haystack.includes(normQuery);
        }
        return true;
      })
      .sort((a, b) => Number(a.studentId) - Number(b.studentId) || Number(b.tokenId) - Number(a.tokenId))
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

  private assertValidInstitutionAuth(
    institutionId: string,
    confirmSignatureCode: string
  ): InternalInstitution {
    const institution = this.institutionsById.get(institutionId.trim().toLowerCase());
    if (!institution) {
      throw new Error("Không tìm thấy trường đại học đã chọn.");
    }
    const normalizedConfirm = confirmSignatureCode.trim().toLowerCase();
    if (normalizedConfirm !== institution.signatureCode) {
      throw new Error(
        "Mã chữ ký bảo mật không chính xác! Vui lòng kiểm tra lại mã chữ ký riêng của trường."
      );
    }
    return institution;
  }

  private countStudentsByInstitution(institutionId: string): number {
    let count = 0;
    for (const s of this.students.values()) {
      if (s.institutionId === institutionId && (s.status ?? "ACTIVE") === "ACTIVE") {
        count += 1;
      }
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
      txHash: s.txHash,
      status: s.status ?? "ACTIVE",
      revokedReason: s.revokedReason,
      reissuedToTokenId: s.reissuedToTokenId,
      reissuedFromTokenId: s.reissuedFromTokenId,
      walletType: s.walletType ?? "EOA",
      smartAccount: s.smartAccount
    };
  }
}
