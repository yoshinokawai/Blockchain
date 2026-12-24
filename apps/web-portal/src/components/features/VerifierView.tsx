"use client";

import { CheckCircle2, Clock, ShieldCheck, XCircle, AlertTriangle } from "lucide-react";
import { VERIFICATION_STEP_LABELS } from "@/data/portalData";
import { useVerifierFlow } from "@/hooks/useVerifierFlow";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";

export function VerifierView() {
  const { qrInput, setQrInput, result, errorMsg, loading, verifyCredential } = useVerifierFlow();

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
            Xác minh 4 bước bắt buộc qua 1-RPC <code>getVerificationSnapshot</code> trong dưới 5 giây — hoàn toàn không cần cài ví MetaMask.
          </p>
        </div>
        <Badge variant="success" className="w-fit">
          <ShieldCheck className="h-3.5 w-3.5" />
          Không yêu cầu ví Web3
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Nhập Payload Xác minh (QR Rút gọn)</CardTitle>
          <CardDescription>
            Dán chuỗi JSON <code>CompactQrPresentation</code> (~400 bytes) nhận từ sinh viên.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={verifyCredential} className="space-y-4">
            <Textarea
              rows={5}
              placeholder='{"v":1,"chainId":80002,"contractAddress":"0x...","tokenId":"1",...}'
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              className="font-mono text-xs"
              required
            />
            <Button type="submit" disabled={loading} size="lg">
              <ShieldCheck className="h-4 w-4" />
              {loading ? "Đang xác minh 4 bước trên chuỗi..." : "Xác minh Bằng cấp ngay"}
            </Button>
          </form>
        </CardContent>
      </Card>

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
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                Kết quả Xác thực:
                <Badge
                  variant={
                    result.status === "VALID"
                      ? "success"
                      : result.status === "REVOKED"
                        ? "destructive"
                        : "warning"
                  }
                  className="text-sm px-3 py-0.5"
                >
                  {result.status}
                </Badge>
              </CardTitle>
              <CardDescription className="mt-1">
                Kiểm tra tại thời điểm {result.verifiedAt}
              </CardDescription>
            </div>
            <Badge variant="secondary" className="gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              {result.totalDurationMs} ms
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            {result.publicMetadata && (
              <div className="grid gap-3 rounded-xl border border-border bg-slate-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted-foreground">Sinh viên</p>
                  <p className="font-semibold text-slate-900">{result.publicMetadata.studentFullName}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Trường cấp bằng</p>
                  <p className="font-semibold text-slate-900">{result.publicMetadata.institutionName}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Văn bằng &amp; Chuyên ngành</p>
                  <p className="font-medium text-slate-800">
                    {result.publicMetadata.degreeTitle} — {result.publicMetadata.major}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Năm tốt nghiệp</p>
                  <p className="font-medium text-slate-800">{result.publicMetadata.graduationYear}</p>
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
