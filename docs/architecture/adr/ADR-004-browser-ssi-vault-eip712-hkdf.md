# ADR-004: Kiến trúc Ví SSI trên Trình duyệt (MetaMask + IndexedDB Vault mã hóa EIP-712/HKDF)

- **Trạng thái:** Đã duyệt (Accepted)
- **Ngày:** 2026-12-13
- **Phụ trách:** TV3 (Web Portal & E2E)

## 1. Bối cảnh (Context)
Một ứng dụng ví SSI di động riêng biệt (React Native/Flutter) tốn nhiều nguồn lực phát triển frontend trong khung thời gian 8 tuần. Sinh viên cần một giao diện đơn giản để lưu giữ Verifiable Credential (VC) và khóa AES của tệp PDF gốc ngay trên thiết bị của mình mà không gửi khóa về server tập trung.

## 2. Quyết định (Decision)
1. **Triển khai trong 1 Web App duy nhất (`apps/web-portal`)** với 3 Route Groups tách biệt: `(issuer)`, `(holder)`, `(verifier)`. Kiến trúc này cho phép tách thành 3 ứng dụng độc lập khi triển khai thực tế mà không cần viết lại logic nghiệp vụ.
2. **SSI Vault cục bộ bằng IndexedDB:**
   - Toàn bộ VC và khóa AES-256 của từng tệp PDF được mã hóa bằng **Vault Master Key** (AES-256-GCM) trước khi lưu vào IndexedDB.
   - **Dẫn xuất khóa (KDF):** Khi sinh viên mở khóa Vault, ứng dụng yêu cầu ký một thông điệp **EIP-712** có cấu trúc và domain cố định (`purpose: "ED-Blockchain SSI Vault Unlock v1"`). Chữ ký trả về được đưa qua **HKDF-SHA256** (kèm salt cố định theo địa chỉ ví) để tạo Vault Master Key ngay trong RAM (không lưu xuống `localStorage`).
3. **Sao lưu & Khôi phục (Backup/Restore):**
   - Cung cấp chức năng **Export/Import Encrypted Vault (`.vault.json`)** để sinh viên chủ động sao lưu phòng trường hợp xóa cache trình duyệt hoặc chuyển máy.

## 3. Hệ quả & Giả định (Assumptions)
- **Ưu điểm:** Không cần backend lưu trữ VC của sinh viên; giảm 50% chi phí phát triển frontend so với xây dựng mobile app riêng; dữ liệu nhạy cảm không bao giờ rời trình duyệt dưới dạng plaintext.
- **Giả định kỹ thuật (RFC 6979):** Cơ chế dẫn xuất khóa từ chữ ký EIP-712 yêu cầu ví EOA sinh chữ ký ECDSA **tất định (deterministic)** theo chuẩn RFC 6979 (MetaMask EOA mặc định tuân thủ chuẩn này). Các ví phần cứng hoặc Smart Contract Wallet (EIP-1271) sinh chữ ký không tất định nằm ngoài phạm vi phiên bản hiện tại và sẽ dùng mật khẩu passphrase bổ sung ở phiên bản mở rộng.
