# Kịch bản Demo Bảo vệ Chuyên đề (DEMO_SCRIPT.md)

> **Thời lượng Demo:** 4 phút 30 giây (nằm trong tổng 15 phút trình bày của nhóm)
> **Mạng mục tiêu:** Polygon Amoy Testnet (`chainId: 80002`) · **Dự phòng:** Video Demo quay sẵn (`report/demo-backup.mp4`) + Local Anvil (`31337`)

---

## 1. Checklist chuẩn bị 30 phút trước giờ bảo vệ

- [ ] Kiểm tra số dư test `POL` của ví Issuer trên **Polygon Amoy** (`>= 0.5 POL`).
- [ ] Kiểm tra `NEXT_PUBLIC_RPC_URL` và `NEXT_PUBLIC_FALLBACK_RPC_URL` đều phản hồi `< 500ms`.
- [ ] Kiểm tra `apps/pinning-service` (`/health` trả `200 OK`) và `apps/web-portal` (`http://localhost:3000`).
- [ ] Chuẩn bị sẵn **2 cửa sổ trình duyệt tách biệt**:
  - **Cửa sổ 1 (Chrome có MetaMask):** Mở sẵn `/issuer` và `/holder`.
  - **Cửa sổ 2 (Chrome Ẩn danh — KHÔNG cài ví MetaMask):** Mở sẵn `/verifier` để chứng minh Nhà tuyển dụng không cần ví Web3.
- [ ] Chuẩn bị sẵn 1 tệp PDF mẫu (`diploma-demo.pdf`, `< 200 KB`) và mở sẵn file video dự phòng `report/demo-backup.mp4` ở tab nền.
- [ ] Sao lưu cục bộ vào thư mục `docs/demo-backup/`: `metadata.json`, `encrypted-pdf.json`, `vc.jwt`, `tokenId` đã mint trước trên Amoy.

---

## 2. Kịch bản Demo từng phút (4 phút 30 giây)

| Thời gian | Người trình bày | Thao tác trực tiếp trên màn hình | Thông điệp nhấn mạnh với Hội đồng |
| :---: | :---: | :--- | :--- |
| **0:00 – 1:00** | **TV1** | Mở `/issuer` → nhập thông tin sinh viên + chọn `diploma-demo.pdf` → bấm **Cấp bằng**. Mở nhanh giao dịch trên **PolygonScan Amoy**. | *"PDF được mã hóa AES-256-GCM ngay tại trình duyệt trước khi pin IPFS; chỉ `vcHash` + `vcCid` + `metadataCid` được neo on-chain dưới dạng ERC721A Soulbound (ERC-5192)."* |
| **1:00 – 2:00** | **TV3** | Chuyển sang `/holder` → ký **EIP-712** mở khóa IndexedDB Vault → hiển thị bằng vừa nhận → bấm **Tạo QR Rút gọn**. Chỉ rõ kích thước payload (`~400 bytes`). | *"Sinh viên giữ toàn quyền kiểm soát trong IndexedDB mã hóa bằng HKDF-SHA256. Nhờ QR Phương án B (~400B), điện thoại quét mượt mà không cần lưu VP trên server tập trung."* |
| **2:00 – 3:00** | **TV3** | Chuyển sang **Cửa sổ Ẩn danh (không có MetaMask)** tại `/verifier` → dán/quét QR → bấm **Xác minh Bằng cấp**. Chỉ rõ 4 dấu tích xanh và đồng hồ đo **< 5 giây**. | *"Nhà tuyển dụng không cần ví Web3, xác minh đủ 4 bước bắt buộc trong vài giây mà không cần liên hệ trường."* |
| **3:00 – 3:45** | **TV2** | Từ `/holder` tạo **Access Grant 24h** → mở link `/verifier/pdf/[grantId]#k=...` ở Cửa sổ Ẩn danh → PDF gốc hiện ra. Mở DevTools Network tab chỉ rõ `#k=...` **không xuất hiện trong HTTP request**. | *"Zero-Knowledge Server: `pinning-service` chỉ cấp ciphertext trong 24h và tuyệt đối không biết khóa AES."* |
| **3:45 – 4:30** | **TV1** | Quay lại `/issuer` bấm **Thu hồi (`revoke`)** → sang `/verifier` bấm xác minh lại đúng mã QR cũ → kết quả lập tức đổi sang **❌ REVOKED** (dù VC trong ví sinh viên vẫn còn). | *"Thu hồi tức thì trên chuỗi mà không burn token để giữ lịch sử kiểm toán. Mất ví cũng xử lý tương tự bằng hàm `reissue()` nguyên tử."* |

---

## 3. Phương án Xử lý Sự cố (Fallback Protocol)

| Sự cố trong lúc bảo vệ | Dấu hiệu | Hành động chuyển đổi tức thì (không lúng túng) |
| :--- | :--- | :--- |
| **Polygon Amoy RPC chậm / nghẽn > 15s** | Giao dịch mint pending quá 15 giây | `viem` tự chuyển sang `NEXT_PUBLIC_FALLBACK_RPC_URL`. Nếu vẫn nghẽn > 20 giây, **chuyển thẳng sang bước 2:00** dùng `tokenId` đã mint sẵn trước giờ bảo vệ trên Amoy. |
| **Mạng phòng bảo vệ mất Internet / Amoy down** | Cả 2 RPC timeout | Tuyên bố rõ với hội đồng: *"Do mạng testnet đang nghẽn/mất kết nối, nhóm xin phép phát video demo quay trực tiếp trên Polygon Amoy từ 30 phút trước (có kèm link tx PolygonScan kiểm chứng)"* và bật `report/demo-backup.mp4`. |
| **Pinata Gateway chậm** | Fetch IPFS > 5s | `storage-crypto` tự động fallback sang gateway dự phòng hoặc `local-dev-memory` trên `pinning-service`. |
