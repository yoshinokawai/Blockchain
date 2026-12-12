# ADR-002: Mô hình Lưu trữ Hybrid (IPFS Public Metadata + AES-256-GCM PDF + Access Grant 24h)

- **Trạng thái:** Đã duyệt (Accepted)
- **Ngày:** 2026-12-13
- **Phụ trách:** TV2 (SSI, Crypto & Storage)

## 1. Bối cảnh (Context)
IPFS là mạng lưu trữ công khai và bất biến; bất kỳ ai có CID đều có thể tải nội dung. Tuy nhiên:
- Nhà tuyển dụng cần xem thông tin xác thực cơ bản trong **< 5 giây** mà không cần cài ví Web3 hay trải qua quy trình trao đổi khóa phức tạp.
- Tệp PDF bằng cấp gốc chứa dữ liệu nhạy cảm (số hiệu bằng, bảng điểm, chữ ký/con dấu chi tiết) không được phép lộ công khai trên IPFS.

## 2. Quyết định (Decision)
Áp dụng mô hình lưu trữ và chia sẻ **Hybrid**:
1. **Public Metadata (Plaintext trên IPFS):** Chỉ lưu các thông tin tối thiểu có sự đồng ý công khai của sinh viên (họ tên, bằng cấp, ngành, năm tốt nghiệp, tên trường, `issuerDid`, `encryptedPdfCid`).
2. **Encrypted PDF (AES-256-GCM trên IPFS):**
   - Mỗi bằng cấp sử dụng một **khóa đối xứng AES-256 ngẫu nhiên riêng biệt** và **IV 12-byte ngẫu nhiên** (mode GCM sinh AuthTag 128-bit chống chỉnh sửa ciphertext).
   - Quá trình mã hóa/giải mã thực hiện **100% tại client (Web Crypto API)**.
3. **Access Grant 24 giờ qua `pinning-service` (Zero-Knowledge Server):**
   - Khi nhà tuyển dụng cần xem PDF gốc, sinh viên ký một `AccessGrantPayload` (`expiresAt <= now + 86400s`).
   - `pinning-service` xác thực chữ ký sinh viên, kiểm tra quyền sở hữu `tokenId` on-chain và chỉ cho phép tải ciphertext PDF trong thời hạn 24h.
   - **Khóa giải mã AES tuyệt đối không gửi lên `pinning-service` hoặc lưu on-chain** — khóa được đính kèm trong **URL fragment (`#k=...`)** để trình duyệt nhà tuyển dụng tự giải mã cục bộ.

## 3. Hệ quả & Phân tích bảo mật (Consequences)
- **Ưu điểm:**
  - Tránh Single Point of Failure về lộ khóa: ngay cả khi `pinning-service` hoặc tài khoản Pinata bị xâm nhập, kẻ tấn công chỉ thu được ciphertext AES-256-GCM.
  - Xác minh metadata cơ bản diễn ra trong `< 5 giây` không cần giải mã PDF.
  - Phù hợp tinh thần **Selective Disclosure** của W3C VC.
- **Giới hạn & Bề mặt tấn công (Đóng góp học thuật #2):**
  - *Analog Hole:* Nếu nhà tuyển dụng đã tải ciphertext và lưu URL fragment `#k=...` về máy trong vòng 24h, họ vẫn có thể giải mã cục bộ sau khi Access Grant hết hạn. Đây là giới hạn cố hữu của phân phối nội dung số (tương tự việc chụp màn hình PDF) và được ghi nhận minh bạch trong phân tích STRIDE.
  - *Chống spam IPFS:* Các endpoint `POST /pin/*` của `pinning-service` yêu cầu chữ ký của địa chỉ đang active trong `IssuerRegistry`.
