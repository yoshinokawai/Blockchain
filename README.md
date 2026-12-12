# ED-Blockchain — Hệ thống Xác thực Danh tính và Bằng cấp trên Blockchain

> **Digital Identity & Academic Credentials Verification System**
> Báo cáo kết thúc chuyên đề Lập trình Blockchain · Nhóm 3 thành viên · Kiến trúc 4 lớp (SSI / W3C VC · ERC721A Soulbound · IPFS + AES-256-GCM · Next.js Web Portal)
> 📊 **Theo dõi tiến độ theo tuần:** Xem [PROGRESS.md](./PROGRESS.md)

---

## 1. Tổng quan dự án

**ED-Blockchain** là hệ thống phát hành, lưu trữ và xác thực bằng cấp đại học phi tập trung, kết hợp chuẩn **Self-Sovereign Identity (SSI — W3C DID/VC)** với **Soulbound NFT (`ERC721A` + `ERC-5192`)** trên mạng EVM (**Polygon Amoy**).

### Bài toán giải quyết
- **Với Nhà tuyển dụng (Verifier):** Xác minh tính xác thực và trạng thái hiệu lực của bằng cấp trong **dưới 5 giây** chỉ bằng cách quét mã QR / mở liên kết trên trình duyệt — **không cần cài đặt ví Web3** và **không cần liên hệ trường đại học**.
- **Với Sinh viên (Holder):** Thực sự sở hữu chứng chỉ của mình trong ví SSI cá nhân (IndexedDB mã hóa), chủ động kiểm soát việc chia sẻ theo nguyên tắc **Selective Disclosure** (công khai thông tin cơ bản, giới hạn quyền truy cập bản PDF gốc trong 24 giờ).
- **Với Trường đại học (Issuer):** Phát hành bằng cấp hàng loạt (batch minting) với chi phí gas thấp, có khả năng thu hồi bằng cấp minh bạch trên chuỗi mà vẫn bảo toàn lịch sử kiểm toán.

---

## 2. Trọng tâm học thuật & Đóng góp chính

Đề tài được định hướng với tỷ trọng **60% chiều sâu học thuật** và **40% sản phẩm demo End-to-End** trên Polygon Amoy. Ba đóng góp định lượng cốt lõi gồm:

1. **Benchmark Gas (`ERC-721` vs `ERC721A` trong ngữ cảnh Soulbound):**
   - Đo đạc và so sánh chi phí gas theo kích thước lô (`1, 5, 10, 50, 100` chứng chỉ) trên 2 kịch bản thực tế:
     - *Kịch bản A:* Batch mint nhiều chứng chỉ cho cùng 1 sinh viên (bằng tốt nghiệp, bảng điểm, chứng chỉ ngoại ngữ).
     - *Kịch bản B:* Batch mint hàng loạt cho nhiều địa chỉ sinh viên khác nhau (`recipients[]`), đánh giá trung thực giới hạn tối ưu storage slot của `ERC721A`.
2. **Phân tích bề mặt tấn công (Attack Surface / STRIDE) cho lưu trữ Off-chain mã hóa:**
   - Đánh giá mô hình lưu trữ **Hybrid** (Public Metadata trên IPFS + tệp PDF gốc mã hóa **AES-256-GCM** + cơ chế Access Grant 24 giờ qua `pinning-service` không giữ khóa).
   - Kiểm thử các kịch bản tấn công: giả mạo ciphertext, tái sử dụng VC đã bị thu hồi, truy cập quá hạn 24h, và phân tích giới hạn *analog hole*.
3. **Đánh giá mức độ tuân thủ chuẩn W3C Verifiable Credentials Data Model:**
   - Lập ma trận đối chiếu mức độ tuân thủ (Đạt / Một phần / Ngoài phạm vi) của hệ thống đối với W3C VC Data Model, W3C DID Core (`did:ethr` trên `EthereumDIDRegistry`, dự phòng `did:key`) và ràng buộc mật mã giữa lớp VC off-chain với trạng thái on-chain.

---

## 3. Kiến trúc hệ thống 4 lớp

```mermaid
flowchart TD
    subgraph L1["Lớp 1: Frontend & Ví SSI (apps/web-portal)"]
        IssuerUI["(issuer) Cổng Trường ĐH"]
        HolderUI["(holder) Ví SSI Sinh viên<br/>MetaMask + IndexedDB Vault"]
        VerifierUI["(verifier) Cổng Nhà tuyển dụng<br/>Không cần cài ví"]
    end

    subgraph L2["Lớp 2: W3C DID & Verifiable Credential (packages/ssi-core)"]
        DIDResolver["did:ethr Resolver<br/>(Fallback: did:key)"]
        VCEngine["Ký & Xác minh VC / VP<br/>(JWT-VC / Selective Disclosure)"]
    end

    subgraph L3["Lớp 3: Lưu trữ Hybrid & Mã hóa (packages/storage-crypto + pinning-service)"]
        AES["AES-256-GCM Client-side<br/>(Mã hóa tệp PDF gốc)"]
        PinService["pinning-service<br/>(Proxy Pinata + Access Grant 24h<br/>KHÔNG lưu khóa AES)"]
        IPFS["IPFS Network<br/>(Public Metadata + Encrypted PDF)"]
    end

    subgraph L4["Lớp 4: Smart Contract On-chain (Polygon Amoy / Anvil)"]
        DIDReg["EthereumDIDRegistry"]
        IssuerReg["IssuerRegistry + AccessControl"]
        SBT["AcademicCredential<br/>(ERC721A + ERC-5192 Soulbound + Revocation)"]
    end

    IssuerUI --> VCEngine
    IssuerUI --> AES
    IssuerUI --> SBT
    HolderUI --> VCEngine
    HolderUI --> AES
    VerifierUI --> VCEngine
    VerifierUI --> SBT

    VCEngine --> DIDResolver
    DIDResolver --> DIDReg
    AES --> PinService
    PinService --> IPFS
    SBT --> IssuerReg
```

### Chi tiết từng lớp

| Lớp | Thành phần | Trách nhiệm chính |
| :--- | :--- | :--- |
| **Lớp 1: Frontend & Ví SSI** | `apps/web-portal` (Next.js App Router) | Tách 3 route groups `(issuer)`, `(holder)`, `(verifier)`. Ví Holder kết hợp **MetaMask** với **IndexedDB** mã hóa cục bộ bằng khóa dẫn xuất từ chữ ký **EIP-712 + HKDF-SHA256** (hỗ trợ Export/Import Vault backup). |
| **Lớp 2: DID & W3C VC** | `packages/ssi-core` | Quản lý danh tính phi tập trung theo chuẩn **`did:ethr`** (hỗ trợ delegate key rotation cho Issuer) kết hợp `EthereumDIDRegistry` triển khai trên Polygon Amoy. Dự phòng `did:key`. Phát hành và xác minh **VC / VP**. |
| **Lớp 3: Lưu trữ & Mã hóa** | `packages/storage-crypto`, `apps/pinning-service` | Áp dụng mô hình **Hybrid**: metadata công khai (tên, ngành, năm, trường) lưu trên IPFS; tệp PDF gốc mã hóa **AES-256-GCM** ngay tại client với khóa riêng cho từng bằng cấp. `pinning-service` chỉ làm proxy giữ API key Pinata và kiểm soát thời hạn Access Grant 24h, **tuyệt đối không lưu khóa AES**. |
| **Lớp 4: On-chain Contracts** | `packages/contracts` (Foundry) | `IssuerRegistry` + `AccessControl` quản lý quyền cấp/thu hồi (`ISSUER_ROLE`, `REVOKER_ROLE`). `AcademicCredential` kế thừa `ERC721A` nhưng khóa chuyển nhượng theo chuẩn **Soulbound (ERC-5192)** và neo hash VC on-chain. |

---

## 4. Các luồng nghiệp vụ cốt lõi

### 4.1. Luồng phát hành bằng cấp (Issuance)
1. Trường (Issuer) nhập thông tin sinh viên (đơn lẻ hoặc tải lên CSV hàng loạt) kèm tệp PDF gốc.
2. Trình duyệt sinh khóa **AES-256-GCM** ngẫu nhiên riêng cho từng bằng cấp để mã hóa tệp PDF gốc; tải cả *Public Metadata* và *Encrypted PDF* lên IPFS thông qua `pinning-service` (có xác thực chữ ký ví Issuer để chống spam).
3. Trường tạo và ký **Verifiable Credential (VC)** theo chuẩn W3C chứa thông tin bằng cấp, CID IPFS, `issuerDID`, `holderDID` và `tokenId` dự kiến.
4. Trường gọi hàm mint trên `AcademicCredential` (Polygon Amoy) để neo `keccak256(VC)` và cấp Soulbound NFT cho địa chỉ ví sinh viên.
5. Sinh viên nhận VC và khóa AES (được mã hóa bảo vệ) lưu vào **IndexedDB Vault** cá nhân.

### 4.2. Luồng chia sẻ & Xác minh nhanh (< 5 giây)
1. Sinh viên tạo **Verifiable Presentation (VP)** đã ký (chứa VC + `tokenId` + `contractAddress` + `chainId`) dưới dạng liên kết / mã QR gọn nhẹ.
2. Nhà tuyển dụng mở trang `(verifier)` (không cần ví Web3). Hệ thống tự động chạy **quy trình xác minh 4 bước bắt buộc**:
   - **Bước 1:** Phân giải `issuerDID` qua `EthereumDIDRegistry` và kiểm tra địa chỉ Issuer còn `active` trong `IssuerRegistry`.
   - **Bước 2:** Xác minh chữ ký mật mã của Issuer trên VC và chữ ký sở hữu của Sinh viên trên VP.
   - **Bước 3:** Đối chiếu hash nội dung với hash được neo on-chain của `tokenId`.
   - **Bước 4:** Truy vấn trạng thái `isRevoked(tokenId) == false` trên Smart Contract.
3. Hiển thị kết quả xác thực (**Hợp lệ / Không hợp lệ / Đã thu hồi**) cùng metadata công khai trong **< 5 giây**.

### 4.3. Luồng cấp quyền xem tệp PDF gốc (Access Grant 24h)
- Khi nhà tuyển dụng cần xem bản PDF gốc chi tiết, sinh viên ký một **Access Grant** có thời hạn 24 giờ.
- `pinning-service` xác thực chữ ký và thời hạn để cấp quyền tải ciphertext PDF tạm thời.
- Khóa giải mã AES được truyền trực tiếp qua **URL fragment (`#k=...`)** (không gửi lên server), trình duyệt nhà tuyển dụng tự giải mã cục bộ bằng AES-256-GCM.

### 4.4. Luồng thu hồi (Revocation) & Mất ví (Wallet Recovery)
- **Thu hồi bằng cấp:** Tài khoản có `REVOKER_ROLE` gọi `revoke(tokenId)`. Token **không bị burn** mà đánh dấu `isRevoked = true` kèm timestamp/lý do để bảo toàn lịch sử kiểm toán. Do VC trong ví sinh viên vẫn tồn tại off-chain, Verifier luôn phải đối chiếu trạng thái on-chain qua `tokenId` trong VP.
- **Mất ví sinh viên:** Áp dụng cơ chế **Re-issuance** — sinh viên xác minh danh tính trực tiếp với trường qua kênh ngoài chuỗi, trường thu hồi `tokenId` cũ (`revoke`) và phát hành `tokenId` + VC mới cho địa chỉ ví mới. *(Hướng mở rộng tương lai: tích hợp ERC-4337 Account Abstraction + Social Recovery).*

---

## 5. Cấu trúc thư mục Monorepo

Dự án sử dụng **pnpm workspaces** với quy tắc phụ thuộc một chiều để tránh circular dependency:

```text
shared-types ──▶ config ──▶ contracts (exports) ──▶ storage-crypto & ssi-core ──▶ apps/*
```

```text
ed-blockchain/
├── apps/
│   ├── web-portal/              # Next.js App Router: 3 route groups (issuer), (holder), (verifier)
│   └── pinning-service/         # Backend proxy pin IPFS (Pinata) & xác thực Access Grant 24h (không giữ khóa AES)
├── packages/
│   ├── contracts/
│   │   ├── src/                 # Smart contracts Solidity (ERC721A Soulbound, IssuerRegistry, AccessControl)
│   │   ├── test/                # Unit test, Fuzz test & Gas Benchmark (Foundry)
│   │   ├── script/              # Script triển khai (Anvil local & Polygon Amoy)
│   │   ├── deployments/         # Địa chỉ contract đã deploy theo từng chainId
│   │   └── exports/             # ABI + address đóng gói cho frontend & ssi-core
│   ├── ssi-core/                # Lớp W3C DID (did:ethr, did:key) & Verifiable Credential / Presentation
│   ├── storage-crypto/          # Mã hóa/giải mã AES-256-GCM (WebCrypto) & IPFS client
│   ├── shared-types/            # Kiểu dữ liệu TypeScript thuần (KHÔNG import từ contracts)
│   └── config/                  # Validate env (Zod) & cấu hình mạng — tách biệt client/server config
├── e2e/                         # Kiểm thử End-to-End (Playwright + Anvil + mock EIP-1193 viem)
├── docs/
│   ├── architecture/
│   │   ├── adr/                 # Architecture Decision Records (ADR-001 → ADR-004)
│   │   └── diagrams/            # Sequence Diagrams & C4 Architecture Model
│   └── benchmarks/              # Số liệu & biểu đồ đo gas (ERC721 vs ERC721A) và độ trễ xác minh
├── .github/workflows/           # CI: lint, typecheck, Foundry test, E2E test
├── report/                      # Báo cáo chuyên đề và slide bảo vệ
├── .env.example                 # Mẫu biến môi trường (tách rõ NEXT_PUBLIC_* và server secrets)
├── tsconfig.base.json           # Cấu hình TypeScript dùng chung ở root
├── eslint.config.mjs            # Cấu hình ESLint dùng chung ở root
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

---

## 6. Công nghệ sử dụng (Tech Stack)

| Hạng mục | Công nghệ | Vai trò |
| :--- | :--- | :--- |
| **Monorepo & Package Manager** | `pnpm workspaces` | Quản lý đa package, đồng bộ types & ABI |
| **Smart Contracts** | Solidity `^0.8.24`, **Foundry** (`forge`, `anvil`), `ERC721A`, OpenZeppelin `AccessControl` | Phát triển, kiểm thử, benchmark gas và deploy |
| **Blockchain Network** | **Anvil** (local dev), **Polygon Amoy** (Testnet) | Mạng EVM mục tiêu (gas thấp, dễ faucet) |
| **DID & Verifiable Credentials** | `did:ethr` (`EthereumDIDRegistry`), `did:key` (fallback), W3C VC/VP (JWT-VC) | Định danh phi tập trung và chứng chỉ số |
| **Mã hóa & Lưu trữ** | Web Crypto API (**AES-256-GCM**, **HKDF-SHA256**), IPFS (Pinata) | Bảo mật PDF gốc & lưu trữ phi tập trung |
| **Frontend & Ví SSI** | Next.js (App Router), TypeScript, Tailwind CSS, `wagmi`, `viem`, IndexedDB | Giao diện 3 vai trò & SSI Wallet trên trình duyệt |
| **Testing & CI** | Foundry Test, Playwright + `viem`, Slither, GitHub Actions | Unit/Fuzz test, E2E flow & kiểm tra bảo mật tĩnh |

---

## 7. Hướng dẫn cài đặt & Chạy thử (Quick Start)

### Yêu cầu môi trường
- **Node.js** `>= 20.x`
- **pnpm** `>= 9.x`
- **Foundry** (`forge`, `cast`, `anvil`) — cài đặt qua [getfoundry.sh](https://getfoundry.sh)
- Tài khoản **Pinata** (JWT API Key) để pin IPFS và ví MetaMask có test POL trên **Polygon Amoy**

### Bước 1: Cài đặt dependencies
```bash
git clone <repository-url>
cd ed-blockchain
pnpm install
```

### Bước 2: Cấu hình biến môi trường
```bash
cp .env.example .env
```
Điền đầy đủ các thông số trong `.env`:
- **Client (`NEXT_PUBLIC_*`):** `NEXT_PUBLIC_CHAIN_ID`, `NEXT_PUBLIC_RPC_URL`, `NEXT_PUBLIC_PINNING_SERVICE_URL`
- **Server / Deployer (không expose ra frontend):** `DEPLOYER_PRIVATE_KEY`, `PINATA_JWT`, `POLYGONSCAN_API_KEY`

### Bước 3: Biên dịch & Chạy test Smart Contracts (Foundry)
```bash
# Biên dịch contracts và export ABI
pnpm --filter @ed-blockchain/contracts build

# Chạy toàn bộ unit test & fuzz test
pnpm --filter @ed-blockchain/contracts test

# Chạy báo cáo benchmark gas (ERC-721 vs ERC721A)
pnpm --filter @ed-blockchain/contracts test:gas
```

### Bước 4: Khởi chạy môi trường phát triển Local (Anvil)
```bash
# Terminal 1: Khởi chạy node EVM local
anvil

# Terminal 2: Deploy EthereumDIDRegistry, IssuerRegistry & AcademicCredential lên Anvil
pnpm --filter @ed-blockchain/contracts deploy:local

# Terminal 3: Khởi chạy pinning-service và web-portal
pnpm dev
```
Sau khi khởi chạy, truy cập các phân hệ trên trình duyệt:
- Cổng Trường đại học (Issuer): `http://localhost:3000/issuer`
- Ví SSI Sinh viên (Holder): `http://localhost:3000/holder`
- Cổng Xác minh Nhà tuyển dụng (Verifier): `http://localhost:3000/verifier`

### Bước 5: Deploy lên Polygon Amoy & Chạy E2E Test
```bash
# Deploy và verify source code trên Polygon Amoy
pnpm --filter @ed-blockchain/contracts deploy:amoy

# Chạy bộ test End-to-End (Playwright + Anvil)
pnpm test:e2e
```

---

## 8. Tài liệu Kiến trúc & ADR

Các quyết định thiết kế quan trọng đều được ghi nhận dưới dạng **Architecture Decision Records (ADR)** trong `docs/architecture/adr/`:

- **`ADR-001`:** Lựa chọn `ERC721A` kết hợp chuẩn Soulbound (`ERC-5192`) và cơ chế thu hồi `isRevoked` không burn.
- **`ADR-002`:** Mô hình lưu trữ Hybrid (IPFS Public Metadata + AES-256-GCM PDF + Access Grant 24h không lộ khóa trên server).
- **`ADR-003`:** Lựa chọn `did:ethr` trên `EthereumDIDRegistry` (Polygon Amoy) cho delegate key rotation và cơ chế re-issuance khi mất ví.
- **`ADR-004`:** Thiết kế SSI Wallet trên trình duyệt bằng IndexedDB với khóa dẫn xuất từ chữ ký EIP-712 + HKDF-SHA256.

---

## 9. Phân công nhóm & Lộ trình 8 tuần

| Thành viên | Phạm vi phụ trách | Đóng góp học thuật chính |
| :--- | :--- | :--- |
| **Thành viên 1** | `packages/contracts`, `packages/config`, CI/CD | Benchmark Gas (`ERC-721` vs `ERC721A` — Kịch bản A & B), bảo mật Smart Contract (Slither) |
| **Thành viên 2** | `packages/ssi-core`, `packages/storage-crypto`, `apps/pinning-service`, `packages/shared-types` | Phân tích bề mặt tấn công (STRIDE) & Ma trận tuân thủ chuẩn W3C VC Data Model |
| **Thành viên 3** | `apps/web-portal`, `e2e/` | Kiến trúc SSI Wallet (IndexedDB Vault), tối ưu UX & đo đạc độ trễ xác minh thực tế (`< 5s`) |

| Giai đoạn | Mốc chính (Milestones) |
| :--- | :--- |
| **Tuần 1** | Chốt kiến trúc 4 lớp, 4 ADR, 3 Sequence Diagrams và đóng băng `shared-types` v1. |
| **Tuần 2** | Hoàn thiện Smart Contracts, lớp AES-256-GCM/IPFS, `pinning-service` và khung UI + IndexedDB Vault. |
| **Tuần 3** | Unit/Fuzz test (>90% coverage), deploy lên **Polygon Amoy**, hoàn thiện `did:ethr` + VC/VP. |
| **Tuần 4** | Chạy Benchmark Gas, hoàn thiện luồng xác minh QR + Access Grant 24h (End-to-End trên Amoy). |
| **Tuần 5** | Audit nội bộ (Slither), kiểm thử tấn công (STRIDE), hoàn thiện Playwright E2E và đo độ trễ xác minh (`< 5s`). |
| **Tuần 6** | **Code Freeze** — Tổng hợp biểu đồ gas, ma trận tuân thủ W3C VC và viết các chương kỹ thuật. |
| **Tuần 7** | Hoàn thiện bản nháp báo cáo, rà soát tính nhất quán số liệu, quay video demo dự phòng. |
| **Tuần 8** | Chỉnh sửa theo góp ý giảng viên, hoàn thiện slide và diễn tập bảo vệ Q&A. |

---

## 10. Giới hạn hiện tại & Hướng phát triển

- **Giả định ví EOA (RFC 6979):** Cơ chế dẫn xuất khóa IndexedDB từ chữ ký EIP-712 yêu cầu ví EOA hỗ trợ chữ ký tất định (như MetaMask mặc định). Hệ thống hỗ trợ Export/Import Vault mã hóa để phòng ngừa mất dữ liệu khi xóa bộ nhớ trình duyệt.
- **Analog Hole trên Access Grant 24h:** Khi hết hạn 24 giờ, liên kết tải ciphertext từ `pinning-service` bị vô hiệu hóa; tuy nhiên nếu nhà tuyển dụng đã lưu bản sao ciphertext và URL fragment `#k=...` cục bộ trước đó thì vẫn có thể giải mã lại.
- **Điểm tập trung duy nhất khi mất ví:** Cơ chế re-issuance hiện yêu cầu xác minh danh tính ngoài chuỗi với Trường. Hướng mở rộng tiếp theo là tích hợp **ERC-4337 (Account Abstraction)** với **Social Recovery** để loại bỏ hoàn toàn sự phụ thuộc vào Issuer khi khôi phục ví.
- **Quyền riêng tư nâng cao:** Mở rộng sang **Zero-Knowledge Proofs (BBS+ Signatures / zk-SNARKs)** để hỗ trợ Selective Disclosure mức trường dữ liệu (ví dụ: chứng minh GPA ≥ 3.2 mà không tiết lộ điểm số chính xác).

---

## Giấy phép

Dự án phục vụ mục đích nghiên cứu và học thuật. Phát hành theo giấy phép **MIT License**.
