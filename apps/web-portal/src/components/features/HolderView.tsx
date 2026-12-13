"use client";

import { Check, Copy, KeyRound, LockOpen, QrCode, Shield } from "lucide-react";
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
    qrByteLength,
    copied,
    unlockAndGenerateSampleQr,
    copyQrPayload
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
              {loading ? "Đang dẫn xuất khóa HKDF-SHA256..." : "Mở khóa Vault & Tạo Mẫu QR Rút gọn"}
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
                Compact QR Payload (Phương án B)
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
          <CardContent className="space-y-3">
            {sampleQr ? (
              <>
                <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-slate-950 p-3.5 text-xs text-slate-100">
                  {sampleQr}
                </pre>
                <Button variant="outline" size="sm" onClick={copyQrPayload}>
                  {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  {copied ? "Đã sao chép payload!" : "Sao chép dán sang cổng Verifier"}
                </Button>
              </>
            ) : (
              <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">
                Bấm nút bên trái để mở khóa Vault và sinh mẫu QR rút gọn.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
