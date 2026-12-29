"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import type {
  CompactQrPresentation,
  HexAddress,
  InstitutionRecord,
  StudentDirectoryRecord
} from "@ed-blockchain/shared-types";
import { createPortalPublicClient } from "@/lib/rpc";
import { deriveVaultMasterKey, loadCredentialsFromVault } from "@/lib/vault";

export interface SocialRecoveryFeedback {
  readonly kind: "UPGRADED" | "RECOVERED";
  readonly message: string;
  readonly detail: string;
}

export function useHolderVault() {
  const [institutions, setInstitutions] = useState<InstitutionRecord[]>([]);
  const [selectedInstitutionId, setSelectedInstitutionId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [students, setStudents] = useState<StudentDirectoryRecord[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState<boolean>(true);
  const [selectedStudent, setSelectedStudent] = useState<StudentDirectoryRecord | null>(null);

  const [unlocked, setUnlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [recordCount, setRecordCount] = useState(0);
  const [sampleQr, setSampleQr] = useState("");
  const [qrImageDataUrl, setQrImageDataUrl] = useState("");
  const [qrOwnerStudent, setQrOwnerStudent] = useState<StudentDirectoryRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // ERC-4337 Smart Account & Social Recovery state
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryFeedback, setRecoveryFeedback] = useState<SocialRecoveryFeedback | null>(null);

  const getPinningBaseUrl = useCallback(() => {
    const { env } = createPortalPublicClient();
    return env.NEXT_PUBLIC_PINNING_SERVICE_URL.replace(/\/+$/, "");
  }, []);

  const fetchStudents = useCallback(
    async (instId: string, query: string, preferTokenId?: string) => {
      if (!instId) return;
      const url = new URL(`${getPinningBaseUrl()}/directory/students`);
      url.searchParams.set("institutionId", instId);
      if (query.trim()) {
        url.searchParams.set("q", query.trim());
      }
      const res = await fetch(url.toString());
      if (!res.ok) {
        throw new Error(`Không thể tải danh sách sinh viên (${res.status})`);
      }
      const data = (await res.json()) as { students: StudentDirectoryRecord[] };
      setStudents(data.students);
      setSelectedStudent((prev) => {
        if (preferTokenId) {
          const hit = data.students.find((s) => s.tokenId === preferTokenId);
          if (hit) return hit;
        }
        return prev && data.students.some((s) => s.tokenId === prev.tokenId)
          ? data.students.find((s) => s.tokenId === prev.tokenId) ?? prev
          : (data.students[0] ?? null);
      });
    },
    [getPinningBaseUrl]
  );

  // Load universities once (and honor optional ?institution=&q= params)
  useEffect(() => {
    let active = true;
    async function loadInstitutions() {
      setLoadingDirectory(true);
      try {
        const res = await fetch(`${getPinningBaseUrl()}/directory/institutions`);
        if (!res.ok) {
          throw new Error(`Không thể tải danh sách trường (${res.status})`);
        }
        const data = (await res.json()) as { institutions: InstitutionRecord[] };
        if (!active) return;
        setInstitutions(data.institutions);

        const params =
          typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
        const paramInst = params?.get("institution")?.toLowerCase() ?? "";
        const paramQ = params?.get("q") ?? "";
        if (paramQ) setSearchQuery(paramQ);

        if (paramInst && data.institutions.some((i) => i.id === paramInst)) {
          setSelectedInstitutionId(paramInst);
        } else {
          setSelectedInstitutionId(data.institutions[0]?.id ?? "all");
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : "Lỗi kết nối pinning-service");
        }
      } finally {
        if (active) setLoadingDirectory(false);
      }
    }
    void loadInstitutions();
    return () => {
      active = false;
    };
  }, [getPinningBaseUrl]);

  // Fetch filtered students whenever selected university or search query changes
  useEffect(() => {
    if (!selectedInstitutionId) return;
    let active = true;
    fetchStudents(selectedInstitutionId, searchQuery).catch((err) => {
      if (active) {
        setErrorMsg(err instanceof Error ? err.message : "Lỗi tìm kiếm sinh viên");
      }
    });
    return () => {
      active = false;
    };
  }, [fetchStudents, selectedInstitutionId, searchQuery]);

  async function generateQrForSelectedStudent(targetStudent?: StudentDirectoryRecord) {
    const target = targetStudent ?? selectedStudent;
    if (!target) {
      setErrorMsg("Vui lòng chọn một sinh viên để tạo mã QR.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `${getPinningBaseUrl()}/directory/students/${encodeURIComponent(target.tokenId)}/qr`,
        { method: "POST" }
      );
      const data = (await res.json()) as {
        qr?: CompactQrPresentation;
        serialized?: string;
        student?: StudentDirectoryRecord;
        error?: string;
      };
      if (!res.ok || !data.serialized || !data.qr) {
        throw new Error(data.error ?? `Không thể ký tạo mã QR (${res.status})`);
      }

      // Unlock local IndexedDB Vault in RAM using the student's ECDSA signature
      if (typeof window !== "undefined" && window.crypto?.subtle && window.indexedDB) {
        const masterKey = await deriveVaultMasterKey(data.qr.holderSignature, target.holderAddress);
        const items = await loadCredentialsFromVault(target.holderAddress, masterKey);
        setRecordCount(Math.max(items.length, 1));
      } else {
        setRecordCount(1);
      }
      setUnlocked(true);

      // Use exact integer pixel scale (8px/module) + ISO 4-module quiet zone so every
      // module has uniform pixel width and decodes 100% reliably in jsQR & phone scanners.
      const dataUrl = await QRCode.toDataURL(data.serialized, {
        scale: 8,
        margin: 4,
        errorCorrectionLevel: "L",
        color: {
          dark: "#000000",
          light: "#ffffff"
        }
      });

      setSelectedStudent(target);
      setQrOwnerStudent(data.student ?? target);
      setSampleQr(data.serialized);
      setQrImageDataUrl(dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể mở khóa Vault hoặc tạo mã QR");
    } finally {
      setLoading(false);
    }
  }

  async function enableSmartAccount() {
    if (!selectedStudent) return;
    setRecoveryBusy(true);
    setErrorMsg(null);
    setRecoveryFeedback(null);
    try {
      const res = await fetch(
        `${getPinningBaseUrl()}/directory/students/${encodeURIComponent(selectedStudent.tokenId)}/enable-smart-account`,
        { method: "POST" }
      );
      const body = (await res.json()) as {
        oldStudent?: StudentDirectoryRecord;
        newStudent?: StudentDirectoryRecord;
        error?: string;
      };
      if (!res.ok || !body.newStudent) {
        throw new Error(body.error ?? `Không thể nâng cấp Smart Account (${res.status})`);
      }

      await fetchStudents(selectedInstitutionId, searchQuery, body.newStudent.tokenId);
      setRecoveryFeedback({
        kind: "UPGRADED",
        message: `Đã nâng cấp ${body.newStudent.fullName} (MSSV ${body.newStudent.studentId}) lên Ví Smart Account ERC-4337!`,
        detail: `Địa chỉ Smart Account: ${body.newStudent.holderAddress.slice(0, 12)}... · Token #${body.newStudent.tokenId} · Đã thiết lập 3 Guardians (ngưỡng 2/3).`
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi nâng cấp Smart Account");
    } finally {
      setRecoveryBusy(false);
    }
  }

  async function executeSocialRecovery() {
    if (!selectedStudent) return;
    setRecoveryBusy(true);
    setErrorMsg(null);
    setRecoveryFeedback(null);
    try {
      const res = await fetch(
        `${getPinningBaseUrl()}/directory/students/${encodeURIComponent(selectedStudent.tokenId)}/social-recovery`,
        { method: "POST" }
      );
      const body = (await res.json()) as {
        student?: StudentDirectoryRecord;
        previousOwner?: HexAddress;
        newOwner?: HexAddress;
        error?: string;
      };
      if (!res.ok || !body.student) {
        throw new Error(body.error ?? `Social Recovery thất bại (${res.status})`);
      }

      await fetchStudents(selectedInstitutionId, searchQuery, body.student.tokenId);
      setRecoveryFeedback({
        kind: "RECOVERED",
        message: `Khôi phục ví bằng 2/3 Guardians thành công — GIỮ NGUYÊN Token #${body.student.tokenId} & địa chỉ ví!`,
        detail: `Owner cũ (${body.previousOwner?.slice(0, 10)}...) đã bị vô hiệu hóa; Owner mới (${body.newOwner?.slice(0, 10)}...) đang điều khiển Smart Account (ERC-1271). QR cũ sẽ báo INVALID, bấm tạo QR mới để xác minh VALID.`
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi thực thi Social Recovery");
    } finally {
      setRecoveryBusy(false);
    }
  }

  async function copyQrPayload() {
    if (!sampleQr) return;
    await navigator.clipboard.writeText(sampleQr);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function downloadQrPng() {
    if (!qrImageDataUrl) return;
    const link = document.createElement("a");
    link.href = qrImageDataUrl;
    const suffix = qrOwnerStudent
      ? `${qrOwnerStudent.institutionId}-${qrOwnerStudent.studentId}`
      : "credential";
    link.download = `ed-blockchain-qr-${suffix}.png`;
    link.click();
  }

  const qrByteLength = sampleQr ? new TextEncoder().encode(sampleQr).byteLength : 0;
  const verifyLink = sampleQr ? `/verifier?qr=${encodeURIComponent(sampleQr)}` : "";

  return {
    institutions,
    selectedInstitutionId,
    setSelectedInstitutionId,
    searchQuery,
    setSearchQuery,
    students,
    loadingDirectory,
    selectedStudent,
    setSelectedStudent,
    unlocked,
    loading,
    recordCount,
    sampleQr,
    qrImageDataUrl,
    qrOwnerStudent,
    qrByteLength,
    verifyLink,
    errorMsg,
    copied,
    recoveryBusy,
    recoveryFeedback,
    generateQrForSelectedStudent,
    enableSmartAccount,
    executeSocialRecovery,
    copyQrPayload,
    downloadQrPng
  };
}
