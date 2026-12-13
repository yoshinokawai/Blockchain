# Đóng góp Học thuật #2: Phân tích Bề mặt Tấn công (STRIDE Threat Model)

> **Phụ trách:** TV2 (SSI, Crypto & Storage)
> **Kiểm chứng tự động:** Toàn bộ 6 nhóm mối đe dọa STRIDE đều có bộ test Proof-of-Concept thực thi tại [e2e/security-poc.test.mjs](../../e2e/security-poc.test.mjs).

---

## 1. Phạm vi & Mô hình Kẻ tấn công (Threat Actors)

Hệ thống xét 4 đối tượng tấn công chính:
1. **A1 — Sinh viên gian lận (Malicious Holder):** Cố tình chỉnh sửa điểm/xếp loại trong VC/PDF, chuyển nhượng bằng cấp sang ví khác, hoặc tái sử dụng VC cũ sau khi bị trường thu hồi.
2. **A2 — Kẻ tấn công bên ngoài (External Attacker):** Giả mạo chữ ký Trường/Sinh viên, spam tệp rác lên Pinata/IPFS, hoặc cố gắng hạ cấp giao thức (`did:ethr` → `did:key`).
3. **A3 — Máy chủ trung gian bị xâm nhập (Compromised `pinning-service` / IPFS Node):** Kẻ tấn công chiếm toàn quyền đọc bộ nhớ và lưu lượng của `pinning-service` hoặc crawl toàn bộ CID công khai trên IPFS.
4. **A4 — Nhà tuyển dụng vượt quyền (Over-reaching Verifier):** Cố gắng truy cập tệp PDF gốc sau khi Access Grant 24 giờ đã hết hạn.

---

## 2. Ma trận Phân tích STRIDE (4 Lớp Kiến trúc)

| Nhóm STRIDE | Kịch bản tấn công cụ thể | Lớp bị tác động | Cơ chế phòng thủ của ED-Blockchain | Trạng thái & PoC |
| :--- | :--- | :--- | :--- | :---: |
| **S — Spoofing** (Giả mạo danh tính) | Giả mạo chữ ký Sinh viên trên `CompactQrPresentation` hoặc giả mạo chữ ký Trường trên `JWT-VC` / `AccessGrant`. | Lớp 2 (`ssi-core`), Lớp 3 (`pinning-service`) | Xác minh chữ ký ECDSA (`viem.verifyMessage`) đối chiếu trực tiếp với `ownerOf(tokenId)` và `IssuerRegistry` + `EthereumDIDRegistry` on-chain. | ✅ Đã test (`PoC-S1`, `PoC-S2`) |
| **T — Tampering** (Sửa đổi dữ liệu) | (1) Sửa 1 byte ciphertext PDF trên IPFS; (2) Sửa nội dung JSON của VC off-chain (VD: đổi xếp loại Khá → Giỏi). | Lớp 2, Lớp 3, Lớp 4 | (1) **AES-256-GCM AuthTag (128-bit)** tự động reject khi giải mã; (2) Bước 3 xác minh đối chiếu `keccak256(canonical VC)` với `vcHash` neo bất biến on-chain. | ✅ Đã test (`PoC-T1`, `PoC-T2`) |
| **R — Repudiation** (Chối bỏ / Tái sử dụng bằng đã thu hồi) | Trường đã thu hồi bằng (`revoke`), nhưng sinh viên vẫn giữ VC cũ trong IndexedDB và đưa mã QR cho nhà tuyển dụng. | Lớp 2, Lớp 4 | Không phụ thuộc hoàn toàn vào chữ ký VC off-chain: Bước 4 bắt buộc truy vấn `getRevocation(tokenId)` on-chain; giữ lịch sử không burn để phục vụ kiểm toán. | ✅ Đã test (`PoC-R1`) |
| **I — Information Disclosure** (Rò rỉ dữ liệu nhạy cảm) | Kẻ tấn công chiếm quyền `pinning-service` hoặc tải ciphertext PDF công khai từ IPFS để đọc bảng điểm/PDF gốc. | Lớp 1, Lớp 3 | Mỗi bằng cấp dùng khóa **AES-256-GCM** ngẫu nhiên riêng; khóa chỉ truyền qua **URL fragment (`#k=...`)** không bao giờ gửi tới HTTP server; IndexedDB mã hóa bằng `EIP-712 + HKDF`. | ✅ Đã test (`PoC-I1`) |
| **D — Denial of Service** (Lạm dụng tài nguyên / Quota) | Spam upload tệp dung lượng lớn làm đầy quota Pinata free tier; tạo Access Grant vô thời hạn (`TTL > 24h`). | Lớp 3 (`pinning-service`) | Chặn `bodyLimit = 5MB`; yêu cầu chữ ký `IssuerRegistry` active trước khi pin; ép cứng `expiresAt - issuedAt <= 86400s` và replay window 5 phút. | ✅ Đã test (`PoC-D1`) |
| **E — Elevation of Privilege** (Leo thang đặc quyền / Downgrade) | (1) Sinh viên chuyển nhượng SBT sang ví khác; (2) Trường đã bị tước quyền vẫn cố mint; (3) Tấn công hạ cấp `did:ethr` → `did:key`. | Lớp 2, Lớp 4 | (1) ERC-5192 `_beforeTokenTransfers` chặn mọi transfer/burn; (2) Modifier `onlyActiveIssuer` kiểm tra `IssuerRegistry`; (3) `parseEthrDid` từ chối tuyệt đối `did:key` ở runtime. | ✅ Đã test (`PoC-E1`, `PoC-E2`) |

---

## 3. Các giới hạn bảo mật được ghi nhận minh bạch (Residual Risks)

1. **Analog Hole trên Access Grant 24 giờ:** Sau 24h, `pinning-service` trả HTTP `403` cho `GET /grants/:grantId/file`. Tuy nhiên, nếu nhà tuyển dụng đã tải ciphertext và lưu lại URL fragment `#k=...` cục bộ trong thời gian hiệu lực, họ vẫn có thể giải mã ngoại tuyến — đây là bản chất mật mã học không thể tránh khỏi (tương đương chụp ảnh màn hình PDF).
2. **Giả định RFC 6979 cho IndexedDB Vault:** Việc dẫn xuất khóa AES từ chữ ký EIP-712 yêu cầu ví EOA sinh chữ ký tất định (MetaMask EOA mặc định tuân thủ). Nếu người dùng mất dữ liệu trình duyệt, cần dùng tệp sao lưu `.vault.json` đã mã hóa.
3. **Điểm tập trung duy nhất khi mất ví (Re-issuance):** Quy trình xác minh danh tính ngoài chuỗi để gọi `reissue()` phụ thuộc vào Trường đại học. Hướng khắc phục dài hạn là tích hợp **ERC-4337 Account Abstraction + Social Recovery**.
