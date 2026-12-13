# Đóng góp Học thuật #1: Benchmark Gas `ERC-721` vs `ERC721A` (Soulbound)

> **Phụ trách:** TV1 (Smart Contracts & Benchmark)
> **Trạng thái:** Đã hoàn thiện contract đối chứng & test harness (`GasBenchmark.t.sol`). Chờ chạy `forge test` để điền số liệu thực đo chính xác.

---

## 1. Thiết kế Thí nghiệm (Methodology)

Để đảm bảo so sánh **công bằng tuyệt đối (apples-to-apples)**, hai contract có logic nghiệp vụ hoàn toàn giống nhau (`AccessControl`, `IssuerRegistry`, `ERC-5192 Soulbound`, lưu `vcHash` + `vcCid` + `metadataCid` trên chuỗi, không burn khi thu hồi):
- **Baseline:** `packages/contracts/src/benchmarks/AcademicCredentialERC721.sol` (OpenZeppelin `ERC721`).
- **Proposed:** `packages/contracts/src/AcademicCredential.sol` (`ERC721A`).
- **Compiler:** Solidity `0.8.24`, Optimizer bật (`runs = 200`), EVM `cancun`.

### 8 Cấu hình Benchmark (`N = 1, 10, 50, 100` × 2 Kịch bản)
- **Kịch bản A (`mintBatchSameRecipient`):** Cấp `N` chứng chỉ cho **cùng 1 ví sinh viên** (ví dụ: Bằng tốt nghiệp + Bảng điểm + Chứng chỉ ngoại ngữ + Chứng chỉ kỹ năng).
- **Kịch bản B (`mintBatch`):** Cấp `N` chứng chỉ cho **`N` địa chỉ ví sinh viên khác nhau** (đợt tốt nghiệp toàn khoa/trường).

### Lệnh chạy thực nghiệm
```bash
cd packages/contracts
forge test --match-path test/benchmarks/GasBenchmark.t.sol -vv
```

---

## 2. Giả thuyết & Phân tích Kiến trúc Storage Slot

1. **Ở Kịch bản A (Cùng 1 địa chỉ nhận):** `ERC721A` chỉ gọi `_mint(recipient, N)` **1 lần duy nhất**, ghi 1 storage slot `_packedOwnerships[startTokenId]` và cộng `N` vào `_packedAddressData[recipient]` (O(1) cho phần ownership). Trong khi đó, `ERC721` tiêu chuẩn phải ghi `_owners[tokenId]` và tăng `_balances[recipient]` lặp lại `N` lần. Do đó `ERC721A` tiết kiệm đáng kể phần overhead sở hữu NFT.
2. **Ở Kịch bản B (Nhiều địa chỉ sinh viên khác nhau):** Mỗi lần đổi `recipients[i]`, cả `ERC721A` lẫn `ERC721` đều phải ghi 1 storage slot ownership mới và cập nhật balance của từng sinh viên. Đồng thời, chi phí lớn nhất của cả hai contract lúc này nằm ở việc ghi `CredentialOnChainData` (`vcHash` + `vcCid` + `metadataCid`). **Kết luận quan trọng:** Trong bài toán cấp bằng đại học cho nhiều ví khác nhau, mức tiết kiệm gas của `ERC721A` nhỏ hơn nhiều so với con số 60–80% thường thấy ở NFT thương mại (mint nhiều NFT cho 1 người mua).

---

## 3. Bảng Số liệu Thực đo (Điền từ output CSV của `GasBenchmark.t.sol`)

### Kịch bản A — Cùng 1 địa chỉ sinh viên (`mintBatchSameRecipient`)

| Batch Size (`N`) | `ERC-721` Total Gas | `ERC721A` Total Gas | Gas / Chứng chỉ (`721A`) | Tiết kiệm Gas (%) |
| :---: | :---: | :---: | :---: | :---: |
| `1` | *(chạy forge)* | *(chạy forge)* | — | — |
| `10` | *(chạy forge)* | *(chạy forge)* | — | — |
| `50` | *(chạy forge)* | *(chạy forge)* | — | — |
| `100` | *(chạy forge)* | *(chạy forge)* | — | — |

### Kịch bản B — `N` địa chỉ sinh viên khác nhau (`mintBatch`)

| Batch Size (`N`) | `ERC-721` Total Gas | `ERC721A` Total Gas | Gas / Chứng chỉ (`721A`) | Tiết kiệm Gas (%) |
| :---: | :---: | :---: | :---: | :---: |
| `1` | *(chạy forge)* | *(chạy forge)* | — | — |
| `10` | *(chạy forge)* | *(chạy forge)* | — | — |
| `50` | *(chạy forge)* | *(chạy forge)* | — | — |
| `100` | *(chạy forge)* | *(chạy forge)* | — | — |
