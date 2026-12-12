import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "ED-Blockchain | Xác thực Danh tính & Bằng cấp",
  description: "Hệ thống Xác thực Danh tính và Bằng cấp trên Blockchain (W3C SSI + ERC721A Soulbound)"
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="vi">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, padding: "2rem" }}>
        {children}
      </body>
    </html>
  );
}
