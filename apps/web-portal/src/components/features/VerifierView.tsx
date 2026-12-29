"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  ImageUp,
  KeyRound,
  ShieldCheck,
  XCircle
} from "lucide-react";
import { VERIFICATION_STEP_LABELS } from "@/data/portalData";
import { useVerifierFlow } from "@/hooks/useVerifierFlow";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";

export function VerifierView() {
  const {
    qrInput,
    setQrInput,
    result,
    errorMsg,
    loading,
    decodingImage,
    uploadedFileName,
    uploadedPreviewUrl,
    verifyCredential,
    handleQrImageUpload
  } = useVerifierFlow();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const hasVerifiedIssuerSig = Boolean(result?.steps[0]?.passed);
  const verifiedStudentId =
    result?.credential?.credentialSubject.studentId ?? result?.publicMetadata?.studentId;

  function onDropFile(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    if (file) {
      void handleQrImageUpload(file);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Cổng Xác minh Nhà tuyển dụng (Verifier)
            </h1>
            <Badge variant="outline">(verifier)</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Tải ảnh mã QR hoặc dán payload để xác minh 4 bước on-chain (kèm đối chiếu mã chữ ký trường) trong dưới 5 giây.
          </p>
        </div>
        <Badge variant="success" className="w-fit">
          <ShieldCheck className="h-3.5 w-3.5" />
          Không yêu cầu ví Web3
        </Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Upload QR Image Card */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ImageUp className="h-5 w-5 text-primary" />
              Tải ảnh Mã QR lên
            </CardTitle>
            <CardDescription>
              Giải mã ảnh QR (.png / .jpg / .webp) trực tiếp tại trình duyệt bằng jsQR và tự động xác minh ngay.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={onDropFile}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                isDragging
                  ? "border-primary bg-primary/5"
                  : "border-border bg-slate-50/70 hover:border-primary/60 hover:bg-slate-50"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  void handleQrImageUpload(file);
                  e.target.value = "";
                }}
              />
              {uploadedPreviewUrl ? (
                <img
                  src={uploadedPreviewUrl}
                  alt="Ảnh QR đã tải lên"
                  className="mb-3 h-32 w-32 rounded-lg border border-border bg-white object-contain p-1.5"
                />
              ) : (
                <ImageUp className="mb-2 h-8 w-8 text-primary/70" />
              )}
              <p className="text-sm font-medium text-slate-800">
                {decodingImage
                  ? "Đang giải mã ảnh QR..."
                  : uploadedFileName
                    ? `Đã chọn: ${uploadedFileName}`
                    : "Kéo thả ảnh QR vào đây hoặc bấm chọn tệp"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Hỗ trợ ảnh QR tải về từ trang Ví SSI Sinh viên (`/holder`)
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={decodingImage || loading}
              onClick={() => fileInputRef.current?.click()}
            >
              <ImageUp className="h-4 w-4" />
              Chọn file ảnh QR từ máy tính
            </Button>
          </CardContent>
        </Card>

        {/* Paste Raw Compact QR JSON Card */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-lg">Hoặc Dán Payload JSON (QR Rút gọn)</CardTitle>
            <CardDescription>
              Dán chuỗi JSON <code>CompactQrPresentation</code> (~400 bytes) nhận từ sinh viên.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={verifyCredential} className="space-y-4">
              <Textarea
                rows={6}
                placeholder='{"v":1,"chainId":31337,"contractAddress":"0x...","tokenId":"1",...}'
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                className="font-mono text-xs"
                required
              />
              <Button type="submit" disabled={loading || decodingImage} size="lg">
                <ShieldCheck className="h-4 w-4" />
                {loading ? "Đang xác minh 4 bước trên chuỗi..." : "Xác minh Bằng cấp ngay"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {errorMsg && (
        <Alert variant="destructive">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>Không thể xác minh:</strong> {errorMsg}
            </div>
          </div>
        </Alert>
      )}

      {result && (
        <Card className="border-2 border-border">
          <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex flex-wrap items-center gap-2">
                Kết quả Xác thực:
                <Badge
                  variant={
                    result.status === "VALID"
                      ? "success"
                      : result.status === "REVOKED"
                        ? "destructive"
                        : "warning"
                  }
                  className="px-3 py-0.5 text-sm"
                >
                  {result.status}
                </Badge>
                {hasVerifiedIssuerSig && (
                  <Badge variant="default" className="gap-1 text-xs">
                    <KeyRound className="h-3 w-3" />
                    Chữ ký trường: Đã xác thực on-chain
                  </Badge>
                )}
              </CardTitle>
              <CardDescription className="mt-1">
                Kiểm tra tại thời điểm {result.verifiedAt}
              </CardDescription>
            </div>
            <Badge variant="secondary" className="w-fit gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              {result.totalDurationMs} ms
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            {result.publicMetadata && (
              <div className="grid gap-3 rounded-xl border border-border bg-slate-50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <p className="text-xs text-muted-foreground">Sinh viên</p>
                  <p className="font-semibold text-slate-900">
                    {result.publicMetadata.studentFullName}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Mã sinh viên (MSSV)</p>
                  <p className="font-mono font-semibold text-slate-900">
                    {verifiedStudentId ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Trường cấp bằng</p>
                  <p className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <Building2 className="h-3.5 w-3.5 text-primary" />
                    {result.publicMetadata.institutionName}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Chữ ký định danh trường</p>
                  <p className="font-medium text-emerald-700">
                    {hasVerifiedIssuerSig
                      ? "Đã đối chiếu khớp on-chain (ẩn mã bí mật)"
                      : "Chưa xác thực / Không khớp"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Văn bằng &amp; Chuyên ngành</p>
                  <p className="font-medium text-slate-800">
                    {result.publicMetadata.degreeTitle} — {result.publicMetadata.major}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Năm tốt nghiệp</p>
                  <p className="font-medium text-slate-800">
                    {result.publicMetadata.graduationYear}
                  </p>
                </div>
              </div>
            )}

            <ul className="divide-y divide-border rounded-xl border border-border">
              {result.steps.map((step) => (
                <li key={step.step} className="flex items-start justify-between gap-4 p-4">
                  <div className="flex items-start gap-3">
                    {step.passed ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                    )}
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {VERIFICATION_STEP_LABELS[step.step] ?? step.step}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{step.detail}</p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    {step.durationMs} ms
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
