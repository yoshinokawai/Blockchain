"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  LockOpen,
  QrCode,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users
} from "lucide-react";
import { useHolderVault } from "@/hooks/useHolderVault";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SelectDropdown } from "@/components/ui/select";

export function HolderView() {
  const {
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
  } = useHolderVault();

  const isSmartAccount = selectedStudent?.walletType === "ERC4337_SMART_ACCOUNT";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Ví SSI Sinh viên (Holder Vault)
            </h1>
            <Badge variant="outline">(holder)</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Chọn trường đại học, tìm sinh viên theo họ tên hoặc MSSV (vd: 1000) để ký tạo mã QR và quản lý khôi phục ví ERC-4337.
          </p>
        </div>
        <Badge variant={unlocked ? "success" : "secondary"} className="w-fit">
          <Shield className="h-3.5 w-3.5" />
          {unlocked ? `Vault đã mở khóa (${recordCount} bằng cấp)` : "Vault đang khóa"}
        </Badge>
      </div>

      {errorMsg && (
        <Alert variant="destructive">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>Lỗi:</strong> {errorMsg}
            </div>
          </div>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Choose University & Search Student */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              1. Chọn Trường &amp; Tìm Sinh viên
            </CardTitle>
            <CardDescription>
              Lọc theo từng trường đại học và tìm kiếm theo họ tên hoặc mã sinh viên (MSSV).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Chọn trường đại học</label>
              <SelectDropdown
                value={selectedInstitutionId}
                onChange={setSelectedInstitutionId}
                placeholder="Chọn trường đại học..."
                options={[
                  {
                    value: "all",
                    label: "Tất cả các trường",
                    meta: `${institutions.length} trường`
                  },
                  ...institutions.map((uni) => ({
                    value: uni.id,
                    label: uni.name,
                    meta: `${uni.studentCount} SV`
                  }))
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">
                Tìm kiếm sinh viên (tên hoặc MSSV)
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Nhập tên sinh viên hoặc MSSV (vd: 1000, Minh An)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Danh sách sinh viên tìm thấy</span>
                <span className="font-medium text-slate-700">{students.length} kết quả</span>
              </div>

              {loadingDirectory ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Đang tải danh sách sinh viên...
                </div>
              ) : students.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Không tìm thấy sinh viên phù hợp. Hãy thử từ khóa khác hoặc phát hành mới ở cổng Issuer.
                </div>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {students.map((stu) => {
                    const isPicked = selectedStudent?.tokenId === stu.tokenId;
                    return (
                      <button
                        type="button"
                        key={stu.tokenId}
                        onClick={() => setSelectedStudent(stu)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                          isPicked
                            ? "border-primary bg-primary/5 ring-1 ring-primary"
                            : "border-border bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800">
                              {stu.studentId}
                            </span>
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {stu.fullName}
                            </p>
                            {stu.walletType === "ERC4337_SMART_ACCOUNT" && (
                              <Badge variant="success" className="text-[10px] px-1.5 py-0">
                                ERC-4337
                              </Badge>
                            )}
                          </div>
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            {stu.major} · {stu.institutionName}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <Badge variant="outline" className="font-mono text-[11px]">
                            Token #{stu.tokenId}
                          </Badge>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <Button
              onClick={() => void generateQrForSelectedStudent()}
              disabled={loading || !selectedStudent}
              size="lg"
              className="w-full"
            >
              <LockOpen className="h-4 w-4" />
              {loading
                ? "Đang dẫn xuất khóa & ký ECDSA..."
                : selectedStudent
                  ? `Mở khóa Vault & Tạo Mã QR cho ${selectedStudent.fullName} (${selectedStudent.studentId})`
                  : "Chọn sinh viên để tạo Mã QR"}
            </Button>
          </CardContent>
        </Card>

        {/* Right: Scannable QR Output */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-primary" />
                2. Compact QR Code (Phương án B)
              </CardTitle>
              {qrByteLength > 0 && (
                <Badge variant={qrByteLength < 600 ? "success" : "warning"}>
                  {qrByteLength} bytes (&lt; 600B)
                </Badge>
              )}
            </div>
            <CardDescription>
              Tải ảnh QR về máy để tải lên trang Nhà tuyển dụng (`/verifier`) hoặc bấm xác minh trực tiếp.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {sampleQr && qrImageDataUrl && qrOwnerStudent ? (
              <>
                <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-white p-4">
                  <img
                    src={qrImageDataUrl}
                    alt={`QR bằng cấp của ${qrOwnerStudent.fullName}`}
                    width={240}
                    height={240}
                    className="h-60 w-60 rounded-md"
                  />
                  <div className="mt-3 text-center">
                    <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <UserCheck className="h-4 w-4 text-emerald-600" />
                      {qrOwnerStudent.fullName} — MSSV: {qrOwnerStudent.studentId}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {qrOwnerStudent.institutionName} · Token #{qrOwnerStudent.tokenId}
                      {qrOwnerStudent.walletType === "ERC4337_SMART_ACCOUNT"
                        ? " · ERC-4337 Smart Account (ERC-1271)"
                        : " · EOA Wallet"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={downloadQrPng}>
                    <Download className="h-4 w-4" />
                    Tải ảnh QR (.png)
                  </Button>
                  <Button variant="outline" size="sm" onClick={copyQrPayload}>
                    {copied ? (
                      <Check className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    {copied ? "Đã sao chép JSON!" : "Sao chép JSON"}
                  </Button>
                  <Link
                    href={verifyLink}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Xác minh ngay ở Verifier
                  </Link>
                </div>

                <details className="rounded-lg border border-border bg-slate-50 p-2.5 text-xs">
                  <summary className="cursor-pointer font-medium text-slate-700">
                    Xem chuỗi JSON payload ({qrByteLength} bytes)
                  </summary>
                  <pre className="mt-2 max-h-40 overflow-auto rounded-md bg-slate-950 p-3 text-xs text-slate-100">
                    {sampleQr}
                  </pre>
                </details>
              </>
            ) : (
              <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                <QrCode className="h-8 w-8 text-slate-300" />
                <p>Chọn trường và sinh viên bên trái, sau đó bấm nút để sinh ảnh mã QR.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Section 3: ERC-4337 Account Abstraction + Social Recovery */}
      {selectedStudent && (
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Sparkles className="h-5 w-5 text-primary" />
                3. Khôi phục Ví Phi tập trung — ERC-4337 Account Abstraction &amp; Social Recovery
              </CardTitle>
              <CardDescription>
                Thay vì phụ thuộc nhà trường gọi <code>reissue()</code>, ví Smart Account cho phép <strong>2/3 Guardians</strong> đổi khóa chủ sở hữu on-chain trong khi <strong>giữ nguyên địa chỉ ví và Token #{selectedStudent.tokenId}</strong>.
              </CardDescription>
            </div>
            <Badge variant={isSmartAccount ? "success" : "secondary"} className="w-fit">
              <ShieldCheck className="h-3.5 w-3.5" />
              {isSmartAccount ? "ERC-4337 Smart Account" : "Ví EOA truyền thống"}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            {!isSmartAccount ? (
              <div className="flex flex-col gap-4 rounded-xl border border-dashed border-border bg-slate-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1 text-sm">
                  <p className="font-semibold text-slate-900">
                    Sinh viên {selectedStudent.fullName} (MSSV {selectedStudent.studentId}) đang dùng ví EOA
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Nâng cấp lên <code>SocialRecoveryAccount</code> (CREATE2, hỗ trợ ERC-4337 &amp; ERC-1271) kèm 3 người bảo hộ để có thể tự khôi phục khóa mà không làm mất Soulbound NFT.
                  </p>
                </div>
                <Button
                  type="button"
                  disabled={recoveryBusy}
                  onClick={() => void enableSmartAccount()}
                  className="shrink-0"
                >
                  <Sparkles className="h-4 w-4" />
                  {recoveryBusy
                    ? "Đang triển khai Smart Account..."
                    : "Nâng cấp lên Smart Account (ERC-4337)"}
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-3 rounded-xl border border-border bg-slate-50 p-4 text-xs sm:grid-cols-3">
                  <div>
                    <p className="text-muted-foreground">Địa chỉ Smart Account (Chủ Token #{selectedStudent.tokenId})</p>
                    <p className="mt-0.5 truncate font-mono font-semibold text-slate-900">
                      {selectedStudent.smartAccount?.accountAddress}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Khóa Owner hiện tại (ERC-1271)</p>
                    <p className="mt-0.5 truncate font-mono font-semibold text-primary">
                      {selectedStudent.smartAccount?.ownerAddress}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Ngưỡng đồng thuận &amp; Số lần khôi phục</p>
                    <p className="mt-0.5 font-semibold text-emerald-700">
                      {selectedStudent.smartAccount?.threshold}/
                      {selectedStudent.smartAccount?.guardians.length} Guardians · Đã khôi phục{" "}
                      {selectedStudent.smartAccount?.recoveryCount ?? 0} lần
                    </p>
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  {selectedStudent.smartAccount?.guardians.map((g) => (
                    <div
                      key={g.address}
                      className="flex items-center gap-2.5 rounded-xl border border-border bg-white p-3 text-xs"
                    >
                      <Users className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{g.label}</p>
                        <p className="truncate font-mono text-muted-foreground">
                          {g.address.slice(0, 10)}...{g.address.slice(-6)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    disabled={recoveryBusy}
                    onClick={() => void executeSocialRecovery()}
                  >
                    <KeyRound className="h-4 w-4" />
                    {recoveryBusy
                      ? "Đang gửi 3 TX Social Recovery on-chain..."
                      : "Mô phỏng mất khóa & Khôi phục bằng 2/3 Guardians"}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Sau khi đổi khóa, ảnh QR cũ từ khóa bị mất sẽ báo <strong>INVALID</strong>; bấm tạo QR mới sẽ báo <strong>VALID</strong> trên đúng Token #{selectedStudent.tokenId}.
                  </span>
                </div>
              </div>
            )}

            {recoveryFeedback && (
              <Alert variant="success">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div className="text-xs leading-relaxed">
                    <p className="font-semibold text-sm">{recoveryFeedback.message}</p>
                    <p className="mt-0.5">{recoveryFeedback.detail}</p>
                  </div>
                </div>
              </Alert>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
