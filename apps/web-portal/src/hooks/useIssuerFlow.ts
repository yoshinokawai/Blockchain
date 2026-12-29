"use client";

import { useCallback, useEffect, useState } from "react";
import type { InstitutionRecord, StudentDirectoryRecord } from "@ed-blockchain/shared-types";
import { validateInstitutionSignatureCode } from "@ed-blockchain/ssi-core";
import { encryptPdf, generateCredentialKey } from "@ed-blockchain/storage-crypto";
import { createPortalPublicClient } from "@/lib/rpc";

export interface IssuerIssuedSummary {
  readonly student: StudentDirectoryRecord;
  readonly fileName: string;
  readonly ciphertextChars: number;
}

export function useIssuerFlow() {
  const [institutions, setInstitutions] = useState<InstitutionRecord[]>([]);
  const [loadingInstitutions, setLoadingInstitutions] = useState(true);

  // Add new university state
  const [newUniName, setNewUniName] = useState("");
  const [newUniCode, setNewUniCode] = useState("");
  const [addingUni, setAddingUni] = useState(false);
  const [uniError, setUniError] = useState<string | null>(null);
  const [uniSuccess, setUniSuccess] = useState<string | null>(null);

  // Issue credential state
  const [selectedInstitutionId, setSelectedInstitutionId] = useState("");
  const [confirmSignatureCode, setConfirmSignatureCode] = useState("");
  const [studentId, setStudentId] = useState("1010");
  const [studentName, setStudentName] = useState("");
  const [degreeTitle, setDegreeTitle] = useState("Cử nhân Đại học");
  const [major, setMajor] = useState("Khoa học Máy tính");
  const [graduationYear, setGraduationYear] = useState("2026");
  const [isIssuing, setIsIssuing] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [issuedSummary, setIssuedSummary] = useState<IssuerIssuedSummary | null>(null);

  const getPinningBaseUrl = useCallback(() => {
    const { env } = createPortalPublicClient();
    return env.NEXT_PUBLIC_PINNING_SERVICE_URL.replace(/\/+$/, "");
  }, []);

  const refreshInstitutions = useCallback(async () => {
    setLoadingInstitutions(true);
    try {
      const res = await fetch(`${getPinningBaseUrl()}/directory/institutions`);
      if (!res.ok) {
        throw new Error(`Không thể tải danh sách trường (${res.status})`);
      }
      const data = (await res.json()) as {
        institutions: InstitutionRecord[];
        nextStudentId: string;
      };
      setInstitutions(data.institutions);
      setStudentId(data.nextStudentId);
      setSelectedInstitutionId((prev) =>
        prev && data.institutions.some((i) => i.id === prev)
          ? prev
          : (data.institutions[0]?.id ?? "")
      );
    } catch (err) {
      setUniError(err instanceof Error ? err.message : "Lỗi kết nối pinning-service");
    } finally {
      setLoadingInstitutions(false);
    }
  }, [getPinningBaseUrl]);

  useEffect(() => {
    void refreshInstitutions();
  }, [refreshInstitutions]);

  async function addUniversity(e: React.FormEvent) {
    e.preventDefault();
    setUniError(null);
    setUniSuccess(null);

    const check = validateInstitutionSignatureCode(newUniCode);
    if (!check.valid) {
      setUniError(check.reason ?? "Mã chữ ký không hợp lệ");
      return;
    }

    setAddingUni(true);
    try {
      const res = await fetch(`${getPinningBaseUrl()}/directory/institutions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: newUniName.trim(),
          signatureCode: check.normalized
        })
      });
      const body = (await res.json()) as InstitutionRecord & { error?: string };
      if (!res.ok) {
        throw new Error(body.error ?? `Lỗi đăng ký trường (${res.status})`);
      }
      setNewUniName("");
      setNewUniCode("");
      setUniSuccess(
        `Đã đăng ký on-chain trường "${body.name}" (mã chữ ký đã được ẩn và bảo mật on-chain — hãy lưu lại vào INSTITUTION_KEYS_README.md).`
      );
      await refreshInstitutions();
      setSelectedInstitutionId(body.id);
    } catch (err) {
      setUniError(err instanceof Error ? err.message : "Không thể thêm trường mới");
    } finally {
      setAddingUni(false);
    }
  }

  async function issueCredential(e: React.FormEvent) {
    e.preventDefault();
    setIssueError(null);
    setIssuedSummary(null);
    setIsIssuing(true);

    try {
      if (!selectedInstitutionId) {
        throw new Error("Vui lòng chọn trường đại học phát hành.");
      }

      // 1. Encrypt diploma PDF locally in the browser (AES-256-GCM, key never sent to server)
      const key = await generateCredentialKey();
      const fileName = `${(studentId || "diploma").trim()}-${selectedInstitutionId}.pdf`;
      const dummyPdf = new TextEncoder().encode(
        `%PDF-1.7 ED-Blockchain Diploma | Institution: ${selectedInstitutionId} | MSSV: ${studentId} | Student: ${studentName} | Major: ${major} | Year: ${graduationYear}`
      );
      const envelope = await encryptPdf(dummyPdf, fileName, key);

      // 2. Sign JWT-VC with the selected university's key & mint Soulbound NFT on Anvil
      const res = await fetch(`${getPinningBaseUrl()}/directory/issue`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          institutionId: selectedInstitutionId,
          confirmSignatureCode,
          studentId: studentId.trim(),
          fullName: studentName.trim(),
          degreeTitle: degreeTitle.trim(),
          major: major.trim(),
          graduationYear: Number(graduationYear)
        })
      });
      const body = (await res.json()) as StudentDirectoryRecord & { error?: string };
      if (!res.ok) {
        throw new Error(body.error ?? `Phát hành thất bại (${res.status})`);
      }

      setIssuedSummary({
        student: body,
        fileName: envelope.originalFileName,
        ciphertextChars: envelope.ciphertextBase64Url.length
      });
      setStudentName("");
      setConfirmSignatureCode("");
      await refreshInstitutions();
    } catch (err) {
      setIssueError(err instanceof Error ? err.message : "Lỗi phát hành bằng cấp");
    } finally {
      setIsIssuing(false);
    }
  }

  const selectedInstitution = institutions.find((i) => i.id === selectedInstitutionId);

  return {
    institutions,
    loadingInstitutions,
    newUniName,
    setNewUniName,
    newUniCode,
    setNewUniCode,
    addingUni,
    uniError,
    uniSuccess,
    addUniversity,
    selectedInstitutionId,
    setSelectedInstitutionId,
    selectedInstitution,
    confirmSignatureCode,
    setConfirmSignatureCode,
    studentId,
    setStudentId,
    studentName,
    setStudentName,
    degreeTitle,
    setDegreeTitle,
    major,
    setMajor,
    graduationYear,
    setGraduationYear,
    isIssuing,
    issueError,
    issuedSummary,
    issueCredential
  };
}
