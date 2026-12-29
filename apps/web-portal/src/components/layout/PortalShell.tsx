"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getNetworkConfig } from "@ed-blockchain/config";
import { PORTAL_NAV_ROUTES } from "@/data/portalData";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface PortalShellProps {
  readonly children: ReactNode;
}

export function PortalShell({ children }: PortalShellProps) {
  const pathname = usePathname();
  const chainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID || 31337);
  const networkLabel =
    chainId === 80002 || chainId === 31337 ? getNetworkConfig(chainId).name : `Chain ${chainId}`;

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-slate-50 via-background to-slate-100/70">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span className="text-base">ED-Blockchain</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1 rounded-full border border-border/80 bg-muted/50 p-1">
            {PORTAL_NAV_ROUTES.map((item) => {
              const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-sm font-medium transition-all",
                    active
                      ? "bg-white text-primary shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <Badge variant="success" className="hidden sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {networkLabel} · W3C SSI
          </Badge>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </main>

      <footer className="border-t border-border/70 bg-white/60 py-5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <span>ED-Blockchain · Digital Identity &amp; Academic Credentials (ERC721A + ERC-5192 + W3C VC)</span>
          <span>Zero-Knowledge AES-256-GCM · Verification Target &lt; 5s</span>
        </div>
      </footer>
    </div>
  );
}
