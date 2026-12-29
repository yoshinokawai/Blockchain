"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileLock2,
  GraduationCap,
  Lock,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Users
} from "lucide-react";
import { useIssuerFlow } from "@/hooks/useIssuerFlow";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SelectDropdown } from "@/components/ui/select";

export function IssuerView() {
  const {
    institutions,
    loadingInstitutions,
    activeInstitutionStudents,
    revokedInstitutionStudents,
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
    issueCredential,
    selectedManageTokenId,
    setSelectedManageTokenId,
    manageSignatureCode,
    setManageSignatureCode,
    manageReason,
    setManageReason,
    isManaging,
    manageError,
    recoveryResult,
    runReissueOrRevoke
  } = useIssuerFlow();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Cổng Trường Đại học (Issuer Portal)
            </h1>
            <Badge variant="outline">(issuer)</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý danh sách trường, cấp bằng Soulbound NFT, thu hồi (<code>revoke</code>) và cấp lại nguyên tử khi mất ví (<code>reissue</code>).
          </p>
        </div>
        <Badge variant="default" className="w-fit">
          <GraduationCap className="h-3.5 w-3.5" />
          {institutions.length} Trường đã đăng ký on-chain
        </Badge>
      </div>

      {/* Section 1: Registered Universities & Add New University */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Building2 className="h-5 w-5 text-primary" />
              Danh sách Trường Đại học được Ủy quyền
            </CardTitle>
            <CardDescription>
              Mỗi trường có ví EVM + <code>did:ethr</code> và mã chữ ký riêng được xác thực trên <code>IssuerRegistry</code>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingInstitutions ? (
              <p className="text-sm text-muted-foreground">Đang tải danh sách trường từ chuỗi...</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {institutions.map((uni) => {
                  const isSelected = uni.id === selectedInstitutionId;
                  return (
                    <button
                      type="button"
                      key={uni.id}
                      onClick={() => setSelectedInstitutionId(uni.id)}
                      className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                        isSelected
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">{uni.name}</p>
                        <Badge variant={isSelected ? "default" : "secondary"} className="shrink-0">
                          <Lock className="h-3 w-3" />
                          Đã bảo mật
                        </Badge>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between text-xs text-muted-foreground">
                        <span className="truncate font-mono">
                          {uni.issuerAddress.slice(0, 8)}...{uni.issuerAddress.slice(-6)}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-slate-700">
                          <Users className="h-3.5 w-3.5" />
                          {uni.studentCount} SV
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <PlusCircle className="h-5 w-5 text-primary" />
              Thêm Trường mới
            </CardTitle>
            <CardDescription>
              Cấp ví EVM &amp; đăng ký mã chữ ký bảo mật riêng lên <code>IssuerRegistry</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={addUniversity} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">Tên trường đại học</label>
                <Input
                  placeholder="VD: Đại học Quốc gia TP.HCM"
                  value={newUniName}
                  onChange={(e) => setNewUniName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Mã chữ ký bảo mật (≥ 2 chữ cái &amp; ≥ 2 chữ số)
                </label>
                <Input
                  type="password"
                  autoComplete="new-password"
                  placeholder="Nhập mã chữ ký (VD: a1b1)..."
                  value={newUniCode}
                  onChange={(e) => setNewUniCode(e.target.value)}
                  className="font-mono"
                  required
                />
              </div>
              <Button type="submit" disabled={addingUni} className="w-full">
                <PlusCircle className="h-4 w-4" />
                {addingUni ? "Đang đăng ký on-chain..." : "Đăng ký Trường mới"}
              </Button>
            </form>

            {uniError && (
              <Alert variant="destructive" className="text-xs">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{uniError}</span>
                </div>
              </Alert>
            )}
            {uniSuccess && (
              <Alert variant="success" className="text-xs">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{uniSuccess}</span>
                </div>
              </Alert>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Section 2: Issue New Credential */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Phát hành Bằng cấp Mới (On-chain)</CardTitle>
            <CardDescription>
              Chọn đúng trường phát hành và nhập mã chữ ký bảo mật riêng của trường để ký W3C JWT-VC và mint Soulbound NFT.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={issueCredential} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-slate-700">Trường phát hành</label>
                  <SelectDropdown
                    value={selectedInstitutionId}
                    onChange={setSelectedInstitutionId}
                    placeholder="Chọn trường đại học..."
                    options={institutions.map((uni) => ({
                      value: uni.id,
                      label: uni.name,
                      meta: `${uni.studentCount} SV`
                    }))}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-slate-700">
                    Mã chữ ký bảo mật của trường
                  </label>
                  <Input
                    type="password"
                    autoComplete="off"
                    placeholder={
                      selectedInstitution
                        ? `Nhập mã chữ ký của ${selectedInstitution.name}...`
                        : "Nhập mã chữ ký riêng của trường..."
                    }
                    value={confirmSignatureCode}
                    onChange={(e) => setConfirmSignatureCode(e.target.value)}
                    className="font-mono"
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-slate-700">Họ và tên sinh viên</label>
                  <Input
                    placeholder="Nguyễn Văn A"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-slate-700">Mã sinh viên (MSSV)</label>
                  <Input
                    placeholder="1010"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    className="font-mono"
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-slate-700">Danh hiệu văn bằng</label>
                  <Input
                    placeholder="Cử nhân Đại học"
                    value={degreeTitle}
                    onChange={(e) => setDegreeTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-slate-700">Chuyên ngành đào tạo</label>
                  <Input
                    placeholder="Khoa học Máy tính"
                    value={major}
                    onChange={(e) => setMajor(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-slate-700">Năm tốt nghiệp</label>
                  <Input
                    type="number"
                    min={2000}
                    max={2100}
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(e.target.value)}
                    required
                  />
                </div>
              </div>

              <Button type="submit" disabled={isIssuing} size="lg" className="w-full sm:w-auto">
                <FileLock2 className="h-4 w-4" />
                {isIssuing
                  ? "Đang mã hóa PDF & Mint on-chain..."
                  : "Mã hóa PDF & Phát hành Bằng cấp On-chain"}
              </Button>
            </form>

            {issueError && (
              <Alert variant="destructive" className="mt-4 text-sm">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{issueError}</span>
                </div>
              </Alert>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Cơ chế Chống Giả mạo 2 Lớp</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm text-muted-foreground">
              <p>
                1. <strong>Mã chữ ký định danh trường:</strong> Mỗi trường có mã định danh riêng (≥ 2 chữ cái &amp; ≥ 2 chữ số) ràng buộc duy nhất trên <code>IssuerRegistry</code>.
              </p>
              <p>
                2. <strong>Chữ ký mật mã ECDSA:</strong> Chỉ khóa riêng của chính trường đó mới ký được W3C JWT-VC và gọi <code>mintSingle</code>.
              </p>
              <p>
                3. <strong>Đối chiếu chéo ở Verifier:</strong> Nếu một trường cố giả mạo trường khác, Bước 1 lập tức bác bỏ (<code>INVALID</code>).
              </p>
            </CardContent>
          </Card>

          <Alert variant="info">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="text-xs leading-relaxed">
                <strong>Bảo mật dữ liệu:</strong> Tệp PDF gốc luôn được mã hóa AES-256-GCM trực tiếp tại trình duyệt; khóa giải mã chỉ lưu cục bộ phía client và không gửi lên server.
              </div>
            </div>
          </Alert>
        </div>
      </div>

      {issuedSummary && (
        <Alert variant="success">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div className="space-y-1 text-sm">
                <p className="font-semibold">
                  Đã cấp bằng thành công on-chain cho {issuedSummary.student.fullName} (MSSV:{" "}
                  <code>{issuedSummary.student.studentId}</code> · Token #
                  {issuedSummary.student.tokenId})!
                </p>
                <p className="text-xs">
                  Trường: <strong>{issuedSummary.student.institutionName}</strong> · Chữ ký trường
                  đã xác thực · PDF mã hóa AES-256-GCM cục bộ:{" "}
                  <code>{issuedSummary.fileName}</code> ({issuedSummary.ciphertextChars} chars).
                </p>
              </div>
            </div>
            <Link
              href={`/holder?institution=${encodeURIComponent(issuedSummary.student.institutionId)}&q=${encodeURIComponent(issuedSummary.student.studentId)}`}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white shadow-sm hover:bg-emerald-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Mở tạo QR ở Holder
            </Link>
          </div>
        </Alert>
      )}

      {/* Section 3: Atomic Reissue (Lost Wallet) & Revoke */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <RefreshCw className="h-5 w-5 text-primary" />
            Thu hồi (<code>revoke</code>) &amp; Cấp lại nguyên tử khi mất ví (<code>reissue</code>)
          </CardTitle>
          <CardDescription>
            Khi sinh viên mất khóa ví EOA và xác minh danh tính trực tiếp với nhà trường, gọi <code>reissue()</code> để vừa thu hồi token cũ (không burn) vừa cấp token mới trong 1 giao dịch nguyên tử.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">
                Chọn bằng cấp đang hiệu lực ({selectedInstitution?.name ?? "Trường đang chọn"})
              </label>
              <SelectDropdown
                value={selectedManageTokenId}
                onChange={setSelectedManageTokenId}
                placeholder="Chọn sinh viên..."
                options={activeInstitutionStudents.map((stu) => ({
                  value: stu.tokenId,
                  label: `${stu.studentId} — ${stu.fullName}`,
                  meta: `Token #${stu.tokenId}`
                }))}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">
                Xác nhận Mã chữ ký trường
              </label>
              <Input
                type="password"
                autoComplete="off"
                placeholder="Nhập mã chữ ký của trường..."
                value={manageSignatureCode}
                onChange={(e) => setManageSignatureCode(e.target.value)}
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Lý do thu hồi / cấp lại</label>
              <Input
                value={manageReason}
                onChange={(e) => setManageReason(e.target.value)}
                placeholder="VD: Mất ví cá nhân"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              disabled={isManaging || !selectedManageTokenId}
              onClick={() => void runReissueOrRevoke("REISSUE")}
            >
              <RefreshCw className="h-4 w-4" />
              {isManaging ? "Đang gửi giao dịch on-chain..." : "Cấp lại nguyên tử (reissue)"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isManaging || !selectedManageTokenId}
              onClick={() => void runReissueOrRevoke("REVOKE")}
              className="border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
            >
              <Ban className="h-4 w-4" />
              Thu hồi bằng (revoke — không burn)
            </Button>
          </div>

          {manageError && (
            <Alert variant="destructive" className="text-sm">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{manageError}</span>
              </div>
            </Alert>
          )}

          {recoveryResult && (
            <Alert variant={recoveryResult.mode === "REISSUE" ? "success" : "info"}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm">
                  {recoveryResult.mode === "REISSUE" && recoveryResult.newStudent ? (
                    <>
                      <p className="font-semibold">
                        Cấp lại nguyên tử thành công cho {recoveryResult.newStudent.fullName} (MSSV{" "}
                        <code>{recoveryResult.newStudent.studentId}</code>)!
                      </p>
                      <p className="mt-0.5 text-xs">
                        Token cũ <code>#{recoveryResult.oldStudent.tokenId}</code> đã chuyển sang{" "}
                        <strong>REVOKED</strong> (không burn) · Token mới{" "}
                        <code>#{recoveryResult.newStudent.tokenId}</code> đã cấp cho ví mới{" "}
                        <code className="font-mono">
                          {recoveryResult.newStudent.holderAddress.slice(0, 10)}...
                        </code>
                        .
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold">
                        Đã thu hồi Token #{recoveryResult.oldStudent.tokenId} của{" "}
                        {recoveryResult.oldStudent.fullName} (MSSV{" "}
                        <code>{recoveryResult.oldStudent.studentId}</code>).
                      </p>
                      <p className="mt-0.5 text-xs">
                        Mã QR cũ của token này khi kiểm tra tại Verifier sẽ lập tức hiển thị trạng
                        thái <strong>REVOKED</strong> ở Bước 4.
                      </p>
                    </>
                  )}
                </div>
                {recoveryResult.newStudent && (
                  <Link
                    href={`/holder?institution=${encodeURIComponent(recoveryResult.newStudent.institutionId)}&q=${encodeURIComponent(recoveryResult.newStudent.studentId)}`}
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white shadow-sm hover:bg-emerald-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Tạo QR mới ở Holder
                  </Link>
                )}
              </div>
            </Alert>
          )}

          {revokedInstitutionStudents.length > 0 && (
            <div className="rounded-xl border border-border bg-slate-50 p-3">
              <p className="mb-2 text-xs font-semibold text-slate-700">
                Lịch sử kiểm toán — Các Token đã thu hồi ({revokedInstitutionStudents.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {revokedInstitutionStudents.map((rev) => (
                  <Badge key={rev.tokenId} variant="destructive" className="font-mono text-xs">
                    Token #{rev.tokenId} · {rev.studentId} ({rev.fullName})
                    {rev.reissuedToTokenId ? ` → #${rev.reissuedToTokenId}` : ""}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
