# Báo cáo Kiểm tra Bảo mật Smart Contract (Static Audit & Slither)

> **Phụ trách:** TV1 (Smart Contracts & Benchmark)
> **Phạm vi kiểm toán:**
> - `packages/contracts/src/EthereumDIDRegistry.sol`
> - `packages/contracts/src/IssuerRegistry.sol`
> - `packages/contracts/src/AcademicCredential.sol`

---

## 1. Lệnh chạy Slither Static Analysis

```bash
cd packages/contracts
slither src/ --filter-paths "lib/|test/|script/" --exclude-informational
```

---

## 2. Danh mục Kiểm tra Bảo mật Thủ công (Manual Security Checklist)

| Hạng mục kiểm tra | Trạng thái | Ghi chú kiểm chứng trong mã nguồn |
| :--- | :---: | :--- |
| **Chặn chuyển nhượng & đốt SBT (ERC-5192)** | ✅ Đạt | `_beforeTokenTransfers` revert mọi trường hợp `from != address(0)`; `approve` và `setApprovalForAll` luôn revert `SoulboundApprovalBlocked()`. |
| **Chuẩn ERC-5192 `locked(tokenId)`** | ✅ Đạt | Kiểm tra `_exists(tokenId)` trước khi trả `true`; phát sự kiện `Locked(tokenId)` khi mint. |
| **Kiểm soát quyền hai lớp (Role + Registry)** | ✅ Đạt | `mintSingle`, `mintBatch`, `mintBatchSameRecipient`, `reissue` yêu cầu đồng thời `onlyRole(ISSUER_ROLE)` và `onlyActiveIssuer` (`IssuerRegistry.isActiveIssuer(msg.sender)`). |
| **Chống thu hồi trùng lặp (Double Revoke)** | ✅ Đạt | `_revokeInternal` kiểm tra `_exists(tokenId)` và `if (rec.isRevoked) revert AlreadyRevoked(tokenId)`. |
| **Tính nguyên tử khi cấp lại (`reissue`)** | ✅ Đạt | `reissue` thực hiện `_revokeInternal(oldTokenId)` và `_issueSingle(newRecipient, ...)` trong cùng 1 transaction; revert toàn bộ nếu 1 trong 2 bước lỗi. |
| **Kiểm tra đầu vào Zero-Address / Empty CID / Zero Hash** | ✅ Đạt | Mọi hàm đều kiểm tra `recipient == address(0)`, `vcHash == bytes32(0)`, `bytes(cid).length == 0`. |
| **Chống tràn số / DoS vòng lặp** | ✅ Đạt | Solidity `0.8.24` có checked arithmetic mặc định; `mintBatch` khuyến nghị giới hạn kích thước lô `<= 100` sinh viên/giao dịch ở tầng UI để nằm trong block gas limit. |
| **Reentrancy** | ✅ Đạt | Sử dụng `_mint` thay vì `_safeMint` trong luồng Soulbound (không gọi external callback `onERC721Received` tới địa chỉ không tin cậy), loại bỏ hoàn toàn bề mặt reentrancy. |

---

## 3. Kết quả Slither (Điền sau khi chạy trên máy có Foundry + Slither)

| Mức độ | Số phát hiện | Xử lý |
| :--- | :---: | :--- |
| High | *(chạy slither)* | — |
| Medium | *(chạy slither)* | — |
| Low | *(chạy slither)* | — |
