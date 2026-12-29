# ADR-005: Tích hợp ERC-4337 Account Abstraction & Social Recovery (kèm ERC-1271) cho Khôi phục Ví Sinh viên

- **Trạng thái:** Đã duyệt & Triển khai (Accepted & Implemented)
- **Ngày:** 2026-12-30
- **Liên quan:** Mở rộng trực tiếp từ [ADR-003](./ADR-003-did-ethr-key-rotation-vs-reissuance.md)

## 1. Bối cảnh (Context)
Bằng cấp học thuật được triển khai dưới dạng **Soulbound NFT (ERC-5192)** nên bị khóa chuyển nhượng vĩnh viễn. Với ví EOA truyền thống (như MetaMask), nếu sinh viên mất khóa riêng (private key / seed phrase), họ buộc phải xác minh danh tính ngoài chuỗi với nhà trường để trường gọi `AcademicCredential.reissue(oldTokenId, newWallet, ...)`.

Mặc dù `reissue()` nguyên tử giải quyết tốt bài toán quản trị giáo dục, nó vẫn tạo ra **điểm phụ thuộc tập trung vào Issuer** khi khôi phục ví và làm thay đổi `tokenId` cũng như địa chỉ ví sở hữu bằng cấp.

## 2. Quyết định (Decision)
Hệ thống hỗ trợ song song **2 cơ chế khôi phục ví** để vừa đáp ứng vận hành thực tế vừa đạt tính tự chủ phi tập trung (Self-Sovereign Identity):

1. **Cơ chế 1 — Re-issuance Nguyên tử (`AcademicCredential.reissue`) cho ví EOA:**
   - Thu hồi `oldTokenId` (không burn để giữ lịch sử kiểm toán) và mint `newTokenId` sang ví mới trong **1 giao dịch nguyên tử**.
   - Bổ sung kiểm tra `UnauthorizedRevoker`: chỉ trường đã phát hành token (hoặc Admin) mới được quyền thu hồi/cấp lại, ngăn chặn thu hồi chéo giữa các trường.
2. **Cơ chế 2 — Smart Contract Wallet tương thích ERC-4337 + Social Recovery (`SocialRecoveryAccount.sol` & `SocialRecoveryAccountFactory.sol`):**
   - Triển khai bằng `CREATE2` với địa chỉ tất định, hỗ trợ:
     - **`validateUserOp` (ERC-4337 v0.7):** tương thích `EntryPoint` để mở rộng Bundler / Paymaster (trả hộ phí gas cho sinh viên).
     - **M-of-N Guardian Social Recovery + Timelock:** ví dụ `2/3` người bảo hộ (Gia đình, Bạn bè, Thiết bị dự phòng) phê duyệt đổi khóa `owner → newOwner` ngay trên **cùng 1 địa chỉ Smart Account**. Chủ ví thật luôn có quyền gọi `cancelRecovery()` trong thời gian timelock để chống kịch bản guardian thông đồng chiếm ví.
     - **`isValidSignature` (ERC-1271):** cho phép `packages/ssi-core` (qua `viem` `publicClient.verifyMessage`) xác minh chữ ký Compact QR trực tiếp trên Smart Account ở Bước 2.

## 3. So sánh Hai Cơ chế Khôi phục

| Tiêu chí | `reissue()` Nguyên tử (EOA) | ERC-4337 Social Recovery (Smart Account) |
| :--- | :--- | :--- |
| **Phụ thuộc Nhà trường (Issuer)** | Có (xác minh danh tính ngoài chuỗi) | Không (tự khôi phục qua M-of-N Guardians) |
| **Thay đổi `tokenId` & địa chỉ ví** | Có (`oldTokenId` → `REVOKED`, cấp `newTokenId`) | **Không** (giữ nguyên `tokenId` & địa chỉ ví) |
| **Trạng thái QR cũ sau khôi phục** | Bước 4 trả `REVOKED` | Bước 2 (ERC-1271) trả `INVALID` tức thì |
| **Chống tấn công chiếm ví** | Quy trình xác minh trực tiếp của trường | Ngưỡng `M-of-N` + `recoveryDelay` timelock + `cancelRecovery()` |
| **Chi phí triển khai ban đầu** | 0 (dùng ví EOA có sẵn) | Tốn gas deploy Smart Account (`CREATE2`, ~1.2M gas 1 lần duy nhất) |

## 4. Kiểm chứng
- Smart Contract tests: [SocialRecoveryAccount.t.sol](../../../packages/contracts/test/SocialRecoveryAccount.t.sol) (kiểm thử timelock 24h, `cancelRecovery`, ERC-1271 rotation & `validateUserOp`).
- SSI Core tests: [ssi.test.mjs](../../../packages/ssi-core/test/ssi.test.mjs) (kiểm thử luồng ERC-1271 trước & sau khôi phục).
- Live E2E: chạy trực tiếp trên `/issuer` (`revoke`/`reissue`) và `/holder` → `/verifier` (nâng cấp ERC-4337 + Social Recovery 2/3 Guardians).
