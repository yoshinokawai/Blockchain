import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PortalShell } from "@/components/layout/PortalShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "ED-Blockchain | Xác thực Danh tính & Bằng cấp",
  description: "Hệ thống Xác thực Danh tính và Bằng cấp trên Blockchain (W3C SSI + ERC721A Soulbound)"
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="vi">
      <body>
        <PortalShell>{children}</PortalShell>
      </body>
    </html>
  );
}
