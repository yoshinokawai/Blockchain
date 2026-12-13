# Báo cáo Đo Độ trễ Xác minh 4 Bước (`< 5 giây`)

> **Phụ trách:** TV3 (Web Portal & E2E)
> **Script đo tự động:** [e2e/measure-latency.mjs](../../e2e/measure-latency.mjs)
> **Phương pháp:** Chạy **30 lần liên tiếp trên cùng 1 `tokenId`** (không mint mới mỗi lần); tách riêng **Lượt 1 (Cold-cache)** và **29 lượt sau (Warm-cache)**, tính `min`, `p50`, `p95`, `max` và kiểm tra ngưỡng mục tiêu **`p95 < 5000 ms`**.

---

## 1. Phân rã Độ trễ theo 4 Bước Xác minh

1. **Bước 1 (`ISSUER_DID_AND_REGISTRY`):** Gọi `eth_call` kiểm tra `IssuerRegistry.isActiveIssuer` và `EthereumDIDRegistry.identityOwner/validDelegate`.
2. **Bước 2 (`VC_VP_SIGNATURES`):** Tải JWT-VC qua `vcCid` (IPFS) và chạy xác minh 2 chữ ký ECDSA cục bộ (`viem.verifyMessage` cho Issuer và Holder).
3. **Bước 3 (`ONCHAIN_HASH_BINDING`):** Canonicalize VC JSON + tính `keccak256` cục bộ và đối chiếu với `vcHash` on-chain.
4. **Bước 4 (`ONCHAIN_REVOCATION_STATUS`):** Kiểm tra cờ `isRevoked` từ snapshot on-chain.

---

## 2. Kết quả Đo đạc

| Môi trường | Số lượt (`N`) | Cold Run #1 (ms) | `min` (ms) | `p50` (ms) | `p95` (ms) | `max` (ms) | Mục tiêu `< 5000 ms` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Local Crypto + Mock RPC/IPFS (Baseline tính toán thuần)** | 30 | `12.11` | `4.79` | `6.52` | `8.69` | `12.11` | ✅ PASS |
| **Polygon Amoy Live Testnet + Pinata Gateway** | 30 | *(chạy sau deploy Amoy)* | — | — | — | — | ⏳ |
