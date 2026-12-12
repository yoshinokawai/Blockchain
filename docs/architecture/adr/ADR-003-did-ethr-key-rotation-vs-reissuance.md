# ADR-003: Lựa chọn `did:ethr` trên Polygon Amoy, Key Rotation và Cơ chế Re-issuance khi mất ví

- **Trạng thái:** Đã duyệt (Accepted)
- **Ngày:** 2026-12-13
- **Phụ trách:** TV2 & TV1

## 1. Bối cảnh (Context)
Hệ thống cần một phương thức định danh phi tập trung (W3C DID) tương thích tự nhiên với hệ sinh thái EVM (Polygon Amoy / Anvil), hỗ trợ trường đại học quản lý khóa ký an toàn, đồng thời có phương án xử lý rõ ràng khi sinh viên làm mất private key ví.

## 2. Quyết định (Decision)
1. **Phương thức DID chính: `did:ethr`** (theo chuẩn ERC-1056):
   - Triển khai `EthereumDIDRegistry` lên **Polygon Amoy** (và Anvil khi phát triển local) như một phần của quy trình deploy tự động.
   - **Mục đích sử dụng Key Rotation của `did:ethr`:** Cho phép Trường đại học (Issuer) tách biệt *Root Identity Key* và *Delegate Signing Key* (ví dụ khóa của phòng đào tạo). Nếu khóa delegate bị lộ hoặc đổi định kỳ, Trường thu hồi/xoay delegate key trên `EthereumDIDRegistry` mà không làm thay đổi DID của Trường.
2. **Phạm vi sử dụng `did:key` (Chỉ dành cho Unit Test):**
   - `did:key` chỉ được dùng làm mock issuer trong unit test nhằm tăng tốc độ kiểm thử mà không cần kết nối RPC.
   - **Tuyệt đối không auto-fallback ngầm** từ `did:ethr` sang `did:key` ở runtime/production để tránh lỗi silent downgrade và làm nhiễu kết quả xác minh.
3. **Định dạng VC & QR Payload (Phương án B — Compact QR ~350–500 bytes):**
   - Sử dụng **JWT-VC** được pin trên IPFS (`vcCid` và `vcHash` neo on-chain).
   - Mã QR sinh viên chia sẻ chỉ chứa payload rút gọn (`tokenId`, `chainId`, `contractAddress`, `holderDid`, `nonce`, `holderSignature` — kích thước ~350–500 bytes, quét cực nhạy từ xa 20–30 cm mà không cần lưu VP trên server tập trung). Verifier đọc `vcCid` từ Smart Contract để tải toàn bộ JWT-VC từ IPFS và xác minh 4 bước.
4. **Xử lý mất ví sinh viên: Re-issuance:**
   - Khi sinh viên mất hoàn toàn root private key, họ **không thể** tự gọi `changeOwner` trên `EthereumDIDRegistry` (vì không có khóa cũ để ký).
   - Quy trình xử lý: Sinh viên xác minh danh tính ngoài chuỗi với Trường → Trường gọi hàm `reissue(oldTokenId, newWallet, newVcHash, newCid)` để **thu hồi token cũ và phát hành token + VC mới** trong một giao dịch nguyên tử.

## 3. Hệ quả & Hướng mở rộng
- **Tính nhất quán học thuật:** Tách bạch rõ vai trò của `did:ethr` key rotation (dành cho delegate key của Issuer khi còn root key) và `re-issuance` (dành cho Holder mất hoàn toàn root key), tránh mâu thuẫn kiến trúc.
- **Điểm tập trung duy nhất:** Re-issuance phụ thuộc vào quy trình xác minh danh tính của Trường — điều này phù hợp thực tế quản trị giáo dục.
- **Hướng mở rộng tương lai:** Tích hợp **ERC-4337 Account Abstraction** kèm **Social Recovery** để sinh viên khôi phục ví không cần phụ thuộc vào Issuer.
