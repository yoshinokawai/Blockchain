"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  LockOpen,
  QrCode,
  Shield
} from "lucide-react";
import { useHolderVault } from "@/hooks/useHolderVault";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function HolderView() {
  const {
    unlocked,
    loading,
    recordCount,
    sampleQr,
    qrImageDataUrl,
    qrByteLength,
    verifyLink,
    errorMsg,
    copied,
    unlockAndGenerateSampleQr,
    copyQrPayload,
    downloadQrPng
  } = useHolderVault();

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
            Lưu trữ W3C VC và khóa PDF trong IndexedDB mã hóa bằng khóa dẫn xuất EIP-712 + HKDF-SHA256.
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
              <strong>Lỗi mở khóa / tạo QR:</strong> {errorMsg}
            </div>
          </div>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              Mở khóa IndexedDB SSI Vault
            </CardTitle>
            <CardDescription>
              Khóa Master Key được dẫn xuất trong RAM từ chữ ký EIP-712 (RFC 6979), tuyệt đối không lưu ra đĩa.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button onClick={unlockAndGenerateSampleQr} disabled={loading} size="lg" className="w-full">
              <LockOpen className="h-4 w-4" />
              {loading ? "Đang dẫn xuất khóa HKDF-SHA256..." : "Mở khóa Vault & Tạo Mã QR Rút gọn"}
            </Button>

            <Alert variant="default" className="text-xs leading-relaxed">
              Hỗ trợ sao lưu / khôi phục <code>.vault.json</code> trong 1 giao dịch IndexedDB nguyên tử để phòng mất dữ liệu khi xóa cache trình duyệt.
            </Alert>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-primary" />
                Compact QR Code (Phương án B)
              </CardTitle>
              {qrByteLength > 0 && (
                <Badge variant={qrByteLength < 600 ? "success" : "warning"}>
                  {qrByteLength} bytes (&lt; 600B)
                </Badge>
              )}
            </div>
            <CardDescription>
              Chỉ chứa định vị on-chain + chữ ký Holder + nonce để điện thoại quét mượt từ xa 20–30 cm.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {sampleQr && qrImageDataUrl ? (
              <>
                <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-white p-4">
                  <img
                    src={qrImageDataUrl}
                    alt="Compact QR Presentation Code"
                    width={240}
                    height={240}
                    className="h-60 w-60 rounded-md"
                  />
                  <p className="mt-2 text-xs text-muted-foreground">
                    Token #1 · Chữ ký ECDSA Holder đã xác thực
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={copyQrPayload}>
                    {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                    {copied ? "Đã sao chép JSON!" : "Sao chép JSON"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={downloadQrPng}>
                    <Download className="h-4 w-4" />
                    Tải ảnh QR (.png)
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
              <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
                Bấm nút bên trái để mở khóa Vault và sinh ảnh mã QR rút gọn.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
