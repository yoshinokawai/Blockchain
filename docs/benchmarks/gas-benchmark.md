# Đóng góp Học thuật #1: Benchmark Gas `ERC-721` vs `ERC721A` (Soulbound)

> **Phụ trách:** TV1 (Smart Contracts & Benchmark)
> **Trạng thái:** ✅ Đã hoàn tất đo đạc thực nghiệm bằng Foundry `1.11.0` (`solc 0.8.24`, optimizer `200 runs`, EVM `cancun`).

---

## 1. Thiết kế Thí nghiệm (Methodology)

Để đảm bảo so sánh **công bằng tuyệt đối (apples-to-apples)**, hai contract có logic nghiệp vụ hoàn toàn giống nhau (`AccessControl`, `IssuerRegistry`, `ERC-5192 Soulbound`, lưu `vcHash` + `vcCid` + `metadataCid` trên chuỗi, không burn khi thu hồi):
- **Baseline:** `packages/contracts/src/benchmarks/AcademicCredentialERC721.sol` (OpenZeppelin `ERC721`).
- **Proposed:** `packages/contracts/src/AcademicCredential.sol` (`ERC721A`).
- **Compiler:** Solidity `0.8.24`, Optimizer bật (`runs = 200`), EVM `cancun`.

### 10 Cấu hình Benchmark (`N = 1, 5, 10, 50, 100` × 2 Kịch bản)
- **Kịch bản A (`mintBatchSameRecipient`):** Cấp `N` chứng chỉ cho **cùng 1 ví sinh viên** (ví dụ: Bằng tốt nghiệp + Bảng điểm + Chứng chỉ ngoại ngữ + Chứng chỉ kỹ năng).
- **Kịch bản B (`mintBatch`):** Cấp `N` chứng chỉ cho **`N` địa chỉ ví sinh viên khác nhau** (đợt tốt nghiệp toàn khoa/trường).

### Lệnh chạy thực nghiệm
```bash
cd packages/contracts
forge test --match-path test/benchmarks/GasBenchmark.t.sol -vv
```

---

## 2. Giả thuyết & Phân tích Kiến trúc Storage Slot

1. **Ở Kịch bản A (Cùng 1 địa chỉ nhận):** `ERC721A` chỉ gọi `_mint(recipient, N)` **1 lần duy nhất**, ghi 1 storage slot `_packedOwnerships[startTokenId]` và cộng `N` vào `_packedAddressData[recipient]` (O(1) cho phần ownership). Trong khi đó, `ERC721` tiêu chuẩn phải ghi `_owners[tokenId]` và tăng `_balances[recipient]` lặp lại `N` lần. Do đó `ERC721A` tiết kiệm **8.14% – 10.38%** tổng gas cho lô từ `5` đến `100` chứng chỉ (tương đương tiết kiệm tới `2,230,293` gas ở lô 100).
2. **Ở Kịch bản B (Nhiều địa chỉ sinh viên khác nhau):** Mỗi lần đổi `recipients[i]`, cả `ERC721A` lẫn `ERC721` đều phải ghi 1 storage slot ownership mới và cập nhật balance của từng sinh viên. Đồng thời, chi phí lớn nhất của cả hai contract lúc này nằm ở việc ghi `CredentialOnChainData` (`vcHash` + `vcCid` + `metadataCid`, chiếm >85% tổng gas mỗi token). **Kết luận quan trọng:** Trong bài toán cấp bằng đại học cho nhiều ví khác nhau, `ERC721A` chỉ tiết kiệm **0.11% – 0.26%** — nhỏ hơn nhiều so với con số 60–80% thường thấy ở NFT thương mại (mint nhiều NFT cho 1 người mua).

---

## 3. Bảng Số liệu Thực đo (Từ `GasBenchmark.t.sol` — Foundry `1.11.0`)

### Kịch bản A — Cùng 1 địa chỉ sinh viên (`mintBatchSameRecipient`)

| Batch Size (`N`) | `ERC-721` Total Gas | `ERC721A` Total Gas | Gas / Chứng chỉ (`721A`) | Chênh lệch / Tiết kiệm (%) |
| :---: | :---: | :---: | :---: | :---: |
| `1` | `280,351` | `278,893` | `278,893` | `-0.52%` |
| `5` | `1,120,316` | `1,029,138` | `205,828` | `-8.14%` |
| `10` | `2,191,785` | `1,988,389` | `198,839` | `-9.28%` |
| `50` | `10,764,828` | `9,662,610` | `193,252` | `-10.24%` |
| `100` | `21,486,798` | `19,256,505` | `192,565` | `-10.38%` |

### Kịch bản B — `N` địa chỉ sinh viên khác nhau (`mintBatch`)

| Batch Size (`N`) | `ERC-721` Total Gas | `ERC721A` Total Gas | Gas / Chứng chỉ (`721A`) | Chênh lệch / Tiết kiệm (%) |
| :---: | :---: | :---: | :---: | :---: |
| `1` | `278,782` | `278,462` | `278,462` | `-0.11%` |
| `5` | `1,225,242` | `1,223,350` | `244,670` | `-0.15%` |
| `10` | `2,408,382` | `2,404,525` | `240,453` | `-0.16%` |
| `50` | `11,881,556` | `11,853,959` | `237,079` | `-0.23%` |
| `100` | `23,727,962` | `23,666,831` | `236,668` | `-0.26%` |
