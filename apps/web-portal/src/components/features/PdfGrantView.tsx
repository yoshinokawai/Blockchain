"use client";

import { Download, FileLock2, Lock, AlertTriangle } from "lucide-react";
import { usePdfGrant } from "@/hooks/usePdfGrant";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface PdfGrantViewProps {
  readonly grantId: string;
}

export function PdfGrantView({ grantId }: PdfGrantViewProps) {
  const { status, errorMsg, fileName, pdfBlobUrl } = usePdfGrant(grantId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Xem Tệp PDF Gốc (Access Grant 24h)
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Grant ID: <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{grantId}</code>
          </p>
        </div>
        <Badge variant="success" className="w-fit">
          <Lock className="h-3.5 w-3.5" />
          Zero-Knowledge Client Decryption
        </Badge>
      </div>

      <Alert variant="success">
        <div className="flex items-start gap-2.5 text-xs leading-relaxed">
          <FileLock2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Ciphertext PDF được tải từ <code>pinning-service</code> theo quyền tạm 24 giờ; khóa{" "}
            <strong>AES-256-GCM</strong> được lấy cục bộ từ URL fragment <code>#k=...</code> và
            giải mã 100% trong trình duyệt (không gửi khóa lên server).
          </span>
        </div>
      </Alert>

      {status === "loading" && (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Đang tải ciphertext PDF và giải mã AES-256-GCM cục bộ...
          </CardContent>
        </Card>
      )}

      {status === "error" && (
        <Alert variant="destructive">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>Truy cập bị từ chối / Lỗi giải mã:</strong> {errorMsg}
            </div>
          </div>
        </Alert>
      )}

      {status === "ready" && pdfBlobUrl && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">{fileName}</CardTitle>
            <a
              href={pdfBlobUrl}
              download={fileName}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
            >
              <Download className="h-3.5 w-3.5" />
              Tải xuống PDF đã giải mã
            </a>
          </CardHeader>
          <CardContent>
            <iframe
              src={pdfBlobUrl}
              title={fileName}
              className="h-[72vh] w-full rounded-lg border border-border"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
