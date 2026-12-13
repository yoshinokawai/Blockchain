import Link from "next/link";
import { ArrowRight, GraduationCap, KeyRound, ShieldCheck, Layers } from "lucide-react";
import { ARCHITECTURE_HIGHLIGHTS, PORTAL_NAV_ROUTES } from "@/data/portalData";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const ROLE_ICONS = [GraduationCap, KeyRound, ShieldCheck] as const;

export function LandingView() {
  return (
    <div className="space-y-12">
      <section className="rounded-2xl border border-border/80 bg-white p-8 shadow-sm sm:p-12">
        <div className="max-w-3xl space-y-5">
          <Badge variant="default" className="px-3 py-1 text-xs">
            W3C Verifiable Credentials · ERC721A Soulbound · AES-256-GCM
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Hệ thống Xác thực Danh tính &amp; Bằng cấp trên Blockchain
          </h1>
          <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
            Cho phép nhà tuyển dụng xác minh tính xác thực và trạng thái hiệu lực bằng cấp trong{" "}
            <strong className="text-foreground">dưới 5 giây</strong> mà không cần cài ví Web3 hay
            liên hệ nhà trường — đồng thời sinh viên thực sự sở hữu chứng chỉ trong ví SSI cá nhân.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/verifier"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90"
            >
              Xác minh Bằng cấp ngay
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/issuer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-input bg-card px-6 text-sm font-medium text-foreground transition hover:bg-accent"
            >
              Mở cổng Trường ĐH (Issuer)
            </Link>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            3 Phân hệ Nghiệp vụ (Route Groups)
          </h2>
          <span className="text-xs text-muted-foreground">Kiến trúc tách quyền truy cập</span>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {PORTAL_NAV_ROUTES.map((route, idx) => {
            const Icon = ROLE_ICONS[idx] ?? ShieldCheck;
            return (
              <Link key={route.href} href={route.href} className="group block">
                <Card className="h-full transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-primary/40 group-hover:shadow-md">
                  <CardHeader>
                    <div className="mb-3 flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="h-5 w-5" />
                      </span>
                      <Badge variant="outline">{route.roleTag}</Badge>
                    </div>
                    <CardTitle className="group-hover:text-primary transition-colors">
                      {route.label}
                    </CardTitle>
                    <CardDescription className="pt-1.5 leading-relaxed">
                      {route.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                      Truy cập phân hệ
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Kiến trúc Bảo mật 4 Lớp
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ARCHITECTURE_HIGHLIGHTS.map((item) => (
            <Card key={item.badge} className="bg-white/80">
              <CardHeader className="pb-3">
                <Badge variant="secondary" className="w-fit">
                  {item.badge}
                </Badge>
                <CardTitle className="pt-2 text-base">{item.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.detail}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
