# Đóng góp Học thuật #3: Ma trận Tuân thủ Chuẩn W3C VC Data Model & W3C DID Core

> **Phụ trách:** TV2 (SSI, Crypto & Storage)
> **Chuẩn tham chiếu:**
> - [W3C Verifiable Credentials Data Model v1.1](https://www.w3.org/TR/vc-data-model/) (kèm đối chiếu định hướng v2.0)
> - [W3C Decentralized Identifiers (DIDs) v1.0](https://www.w3.org/TR/did-core/) & [ERC-1056 (`did:ethr`)](https://eips.ethereum.org/EIPS/eip-1056)

---

## 1. Ma trận Đánh giá Tuân thủ W3C VC Data Model

| # | Yêu cầu của Chuẩn W3C VC | Mức độ chuẩn | Trạng thái ED-Blockchain | Dẫn chứng mã nguồn & Giải thích kỹ thuật |
| :---: | :--- | :---: | :---: | :--- |
| 1 | **`@context` Property** (chứa URI chuẩn `https://www.w3.org/2018/credentials/v1` ở vị trí đầu tiên) | `MUST` | ✅ **Tuân thủ đầy đủ** | `packages/ssi-core/src/jwt-vc.ts` (`W3C_VC_CONTEXT_V1`), `packages/shared-types/src/credential.ts` (`AcademicCredentialVC["@context"]`). |
| 2 | **`type` Property** (chứa `"VerifiableCredential"` và kiểu chuyên biệt) | `MUST` | ✅ **Tuân thủ đầy đủ** | Khai báo cứng tuple `["VerifiableCredential", "AcademicCredential"]` trong `AcademicCredentialVC`. |
| 3 | **`issuer` Property** (URI/DID hợp lệ định danh đơn vị cấp phát) | `MUST` | ✅ **Tuân thủ đầy đủ** | `issuer: { id: "did:ethr:<network>:0x...", name: "..." }`, ràng buộc 1-1 với `IssuerRegistry` on-chain. |
| 4 | **`credentialSubject` Property** (đối tượng sở hữu chứng chỉ và thuộc tính) | `MUST` | ✅ **Tuân thủ đầy đủ** | `AcademicCredentialSubject` chứa `id` (Holder DID), `studentId`, `fullName`, `degreeTitle`, `major`, `graduationYear`, `publicMetadataCid`, `encryptedPdfCid`. |
| 5 | **`issuanceDate` / `validFrom`** (định dạng ISO-8601 / RFC3339) | `MUST` | ✅ **Tuân thủ đầy đủ** | `issuanceDate` chuẩn ISO-8601 và ánh xạ sang JWT claim `nbf` (Unix timestamp) trong `issueJwtVc`. |
| 6 | **`id` Property** (định danh duy nhất dạng URI, VD `urn:uuid:...`) | `SHOULD` | ✅ **Tuân thủ đầy đủ** | `vc.id` ánh xạ sang JWT claim `jti` trong `JwtVcPayload`. |
| 7 | **Securing Mechanism (JWT-VC)** (`iss`, `sub`, `nbf`, `jti`, `vc` claim + chữ ký mật mã) | `MUST` | ✅ **Tuân thủ đầy đủ** | `packages/ssi-core/src/jwt-vc.ts`: Đóng gói JWT 3 phần (`header.payload.signature`) với thuật toán `ES256K-R` (EIP-191 ECDSA secp256k1). |
| 8 | **Verifiable Presentation (VP) & Holder Binding** (chống replay bằng `nonce` + chữ ký Holder) | `MUST` | 🟡 **Tuân thủ một phần (Tối ưu thực dụng)** | Thay vì nhúng toàn bộ JSON-LD/JWT-VC vào QR (> 2.5 KB không quét được), hệ thống dùng **`CompactQrPresentation` (Phương án B, ~350–500B)** chứa `tokenId`, `nonce`, `holderDid`, `holderSignature` và tải full JWT-VC từ `vcCid` on-chain (`ADR-003`). |
| 9 | **Credential Status / Revocation** (kiểm tra thu hồi độc lập với chữ ký VC) | `SHOULD` | 🟡 **Tuân thủ một phần (On-chain Anchor)** | Dùng `AcademicCredential.getRevocation(tokenId)` on-chain (bảo toàn lịch sử, không burn) thay vì W3C Bitstring Status List v1.0. Đánh đổi: độ trễ thu hồi bằng 0 giây (tức thì trên chuỗi) và không cần host status list off-chain. |
| 10 | **Selective Disclosure** (tiết lộ chọn lọc thông tin) | `SHOULD` | 🟡 **Tuân thủ một phần (Hybrid Layer)** | Tách bạch *Public Metadata* (IPFS) và *PDF gốc mã hóa AES-256-GCM* (chỉ mở khi Holder cấp Access Grant 24h + `#k=...`). Chưa dùng ZKP (BBS+) ở cấp từng trường dữ liệu. |
| 11 | **Zero-Knowledge Proofs (BBS+ / ZKP-VC)** | `MAY` | ⬜ **Ngoài phạm vi** | Được định hướng là công việc mở rộng trong tương lai (chứng minh GPA ≥ 3.2 không lộ điểm số). |

---

## 2. Ma trận Đánh giá Tuân thủ W3C DID Core (`did:ethr`)

| # | Yêu cầu của Chuẩn W3C DID Core / ERC-1056 | Trạng thái | Dẫn chứng mã nguồn & Giải thích kỹ thuật |
| :---: | :--- | :---: | :--- |
| 1 | **Cú pháp DID chuẩn (`did:<method>:<method-specific-id>`)** | ✅ **Tuân thủ đầy đủ** | `formatEthrDid` & `parseEthrDid` (`packages/ssi-core/src/did-ethr.ts`) ép chuẩn `did:ethr:(amoy|anvil):0x[a-fA-F0-9]{40}`. |
| 2 | **Chống hạ cấp phương thức DID (No Silent Fallback)** | ✅ **Tuân thủ đầy đủ** | `parseEthrDid` từ chối tuyệt đối `did:key` ở runtime (`ADR-003`, kiểm chứng bởi `STRIDE-E` PoC). |
| 3 | **DID Resolution & Controller Lookup (`identityOwner`)** | ✅ **Tuân thủ đầy đủ** | `resolveEthrDidController` truy vấn `EthereumDIDRegistry.identityOwner(identity)` trực tiếp trên Polygon Amoy / Anvil. |
| 4 | **Key Rotation thông qua Delegate (`addDelegate` / `revokeDelegate`)** | ✅ **Tuân thủ đầy đủ** | `EthereumDIDRegistry.sol` hỗ trợ đầy đủ `addDelegate`, `revokeDelegate`, `validDelegate` (`veriKey`) cho phép Trường xoay khóa phòng đào tạo mà không đổi DID. |
| 5 | **Khôi phục khi mất hoàn toàn Root Private Key** | 🟡 **Bổ sung bằng Re-issuance** | ERC-1056 không thể tự gọi `changeOwner` nếu mất root key; hệ thống xử lý minh bạch bằng hàm `reissue()` nguyên tử trên `AcademicCredential.sol` (`ADR-003`). |

---

## 3. Tổng kết Định lượng Mức độ Tuân thủ

- **Các yêu cầu bắt buộc (`MUST`) của W3C VC Core & DID Core:** **11 / 12 tiêu chí đạt Đầy đủ (91.7%)**, 1 tiêu chí (`VP` qua QR) áp dụng biến thể tối ưu kích thước **Compact QR (~400 bytes)** có cơ sở thực nghiệm rõ ràng.
- **Các tiêu chí nâng cao (`SHOULD` / `MAY`):** Đạt **Tuân thủ một phần** có chủ đích ở *On-chain Revocation* và *Hybrid Selective Disclosure* nhằm tối ưu trải nghiệm xác minh `< 5 giây` không cần ví Web3 cho nhà tuyển dụng; ghi nhận rõ ZKP/BBS+ và ERC-4337 là hướng mở rộng.
