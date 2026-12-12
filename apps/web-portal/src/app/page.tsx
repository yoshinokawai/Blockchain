import Link from "next/link";

export default function HomePage() {
  return (
    <main style={{ maxWidth: 840, margin: "0 auto" }}>
      <h1>ED-Blockchain</h1>
      <p>Hệ thống Xác thực Danh tính và Bằng cấp trên Blockchain (Polygon Amoy / W3C SSI).</p>
      <nav style={{ display: "flex", gap: "1rem", marginTop: "1.5rem" }}>
        <Link href="/issuer">Cổng Trường ĐH (Issuer)</Link>
        <Link href="/holder">Ví SSI Sinh viên (Holder)</Link>
        <Link href="/verifier">Cổng Xác minh Nhà tuyển dụng (Verifier)</Link>
      </nav>
    </main>
  );
}
