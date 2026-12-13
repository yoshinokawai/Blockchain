export interface NavRouteItem {
  readonly href: string;
  readonly label: string;
  readonly roleTag: string;
  readonly description: string;
}

export interface ArchitectureHighlight {
  readonly badge: string;
  readonly title: string;
  readonly detail: string;
}

export const PORTAL_NAV_ROUTES: readonly NavRouteItem[] = [
  {
    href: "/issuer",
    label: "Trường ĐH (Issuer)",
    roleTag: "(issuer)",
    description:
      "Mã hóa AES-256-GCM cục bộ, ký W3C JWT-VC và phát hành hàng loạt Soulbound NFT (ERC721A + ERC-5192)."
  },
  {
    href: "/holder",
    label: "Ví SSI Sinh viên (Holder)",
    roleTag: "(holder)",
    description:
      "Lưu trữ bằng cấp trong IndexedDB mã hóa (EIP-712 + HKDF), tạo mã QR rút gọn (~400B) và cấp quyền xem PDF 24h."
  },
  {
    href: "/verifier",
    label: "Nhà tuyển dụng (Verifier)",
    roleTag: "(verifier)",
    description:
      "Xác minh 4 bước bắt buộc trong < 5 giây hoàn toàn không cần cài đặt ví Web3 hay liên hệ nhà trường."
  }
];

export const ARCHITECTURE_HIGHLIGHTS: readonly ArchitectureHighlight[] = [
  {
    badge: "Lớp 1 · SSI Wallet",
    title: "IndexedDB Vault (EIP-712 + HKDF)",
    detail: "Khóa giải mã chỉ tồn tại trong RAM, hỗ trợ sao lưu .vault.json và 3 route groups tách biệt."
  },
  {
    badge: "Lớp 2 · W3C DID/VC",
    title: "did:ethr + Compact QR (~400B)",
    detail: "Tuân thủ 91.7% tiêu chí MUST của W3C VC, chặn silent downgrade did:key, quét QR mượt từ xa."
  },
  {
    badge: "Lớp 3 · Hybrid IPFS",
    title: "AES-256-GCM + Access Grant 24h",
    detail: "Zero-Knowledge Server không giữ khóa AES; khóa truyền qua URL fragment #k=... giải mã cục bộ."
  },
  {
    badge: "Lớp 4 · Polygon Amoy",
    title: "ERC721A + ERC-5192 Soulbound",
    detail: "Chặn chuyển nhượng, thu hồi không burn giữ lịch sử kiểm toán, truy vấn 1-RPC < 5 giây."
  }
];

export const VERIFICATION_STEP_LABELS: Record<string, string> = {
  ISSUER_DID_AND_REGISTRY: "Bước 1 · Xác thực IssuerRegistry & did:ethr",
  VC_VP_SIGNATURES: "Bước 2 · Kiểm tra chữ ký số Issuer (VC) & Holder (QR)",
  ONCHAIN_HASH_BINDING: "Bước 3 · Đối chiếu keccak256(VC) với hash on-chain",
  ONCHAIN_REVOCATION_STATUS: "Bước 4 · Kiểm tra trạng thái thu hồi on-chain"
};
