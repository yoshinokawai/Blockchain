"use client";

import { FileLock2, GraduationCap, ShieldAlert, CheckCircle2 } from "lucide-react";
import { useIssuerFlow } from "@/hooks/useIssuerFlow";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function IssuerView() {
  const {
    studentName,
    setStudentName,
    studentWallet,
    setStudentWallet,
    major,
    setMajor,
    graduationYear,
    setGraduationYear,
    isEncrypting,
    preview,
    runLocalEncryptionDemo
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
            Mã hóa PDF bằng AES-256-GCM tại trình duyệt, ký W3C JWT-VC và cấp Soulbound NFT (ERC721A + ERC-5192).
          </p>
        </div>
        <Badge variant="default" className="w-fit">
          <GraduationCap className="h-3.5 w-3.5" />
          MAX_BATCH_SIZE = 100
        </Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Phát hành Bằng cấp Mới</CardTitle>
            <CardDescription>
              Dữ liệu PDF gốc được mã hóa cục bộ trước khi tải lên IPFS qua pinning-service.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={runLocalEncryptionDemo} className="space-y-4">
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
                  <label className="text-sm font-medium text-slate-700">Năm tốt nghiệp</label>
                  <Input
                    placeholder="2026"
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-slate-700">Địa chỉ ví sinh viên (EVM)</label>
                <Input
                  placeholder="0x..."
                  value={studentWallet}
                  onChange={(e) => setStudentWallet(e.target.value)}
                  className="font-mono text-xs"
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

              <Button type="submit" disabled={isEncrypting} size="lg" className="w-full sm:w-auto">
                <FileLock2 className="h-4 w-4" />
                {isEncrypting ? "Đang mã hóa AES-256-GCM..." : "Mã hóa PDF & Chuẩn bị Phát hành"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Quy trình Bảo mật Issuer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm text-muted-foreground">
              <p>1. Sinh khóa AES-256 ngẫu nhiên riêng cho từng bằng cấp.</p>
              <p>2. Mã hóa PDF bằng AES-256-GCM (IV 12-byte + AuthTag 128-bit).</p>
              <p>3. Pin ciphertext &amp; metadata qua chữ ký IssuerRegistry.</p>
              <p>4. Neo <code className="text-xs">vcHash</code> + <code className="text-xs">vcCid</code> on-chain (không thể chuyển nhượng).</p>
            </CardContent>
          </Card>

          <Alert variant="info">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="text-xs leading-relaxed">
                <strong>Thu hồi &amp; Cấp lại:</strong> Hàm <code>revoke()</code> giữ lịch sử kiểm toán (không burn); <code>reissue()</code> xử lý mất ví trong 1 giao dịch nguyên tử.
              </div>
            </div>
          </Alert>
        </div>
      </div>

      {preview && (
        <Alert variant="success">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div className="space-y-1">
              <p className="font-semibold">Đã mã hóa AES-256-GCM cục bộ thành công!</p>
              <p className="text-xs">
                Tệp: <strong>{preview.fileName}</strong> · Ciphertext:{" "}
                <code>{preview.ciphertextChars} chars</code> · IV: <code>{preview.ivPreview}</code> ·
                Khóa AES (chỉ giữ phía client): <code>{preview.keyPreview}</code>
              </p>
            </div>
          </div>
        </Alert>
      )}
    </div>
  );
}
