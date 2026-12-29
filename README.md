# ED-Blockchain — Hệ thống Xác thực Danh tính và Bằng cấp trên Blockchain

> **Digital Identity & Academic Credentials Verification System**
> Báo cáo kết thúc chuyên đề Lập trình Blockchain · Nhóm 3 thành viên · Kiến trúc 4 lớp (**W3C DID/VC (`did:ethr`)** · **ERC721A + ERC-5192 Soulbound** · **IPFS + AES-256-GCM** · **Next.js 15 App Router**)
> 📊 **Tiến độ chi tiết:** [PROGRESS.md](./PROGRESS.md) · **Giải thích Công nghệ (7 phần):** [docs/TECH_STACK_README.md](./docs/TECH_STACK_README.md) · **Kịch bản Demo:** [docs/DEMO_SCRIPT.md](./docs/DEMO_SCRIPT.md)

---

## 1. Tổng quan dự án

**ED-Blockchain** là hệ thống phát hành, lưu trữ và xác thực bằng cấp đại học phi tập trung, kết hợp chuẩn **Self-Sovereign Identity (SSI — W3C DID/VC)** với **Soulbound NFT (`ERC721A` + `ERC-5192`)** trên mạng EVM (**Anvil Local `31337`** / **Polygon Amoy Testnet `80002`**).

### Bài toán giải quyết
- **Với Nhà tuyển dụng (Verifier — `/verifier`):** Xác minh tính xác thực và trạng thái hiệu lực của bằng cấp trong **dưới 5 giây** bằng cách **tải/kéo-thả ảnh mã QR**, mở liên kết hoặc dán payload JSON — **hoàn toàn không cần cài ví Web3** và **không cần liên hệ nhà trường**.
- **Với Sinh viên (Holder — `/holder`):** Lưu trữ bằng cấp trong **IndexedDB SSI Vault** mã hóa cục bộ (EIP-712 + HKDF-SHA256), chọn trường & tìm theo họ tên/MSSV để sinh **ảnh mã QR rút gọn (`~374 bytes < 600B`)**, cấp quyền xem PDF gốc 24h, và có thể **nâng cấp lên Smart Account (ERC-4337)** để tự khôi phục ví bằng **2/3 Guardians (Social Recovery)** mà vẫn giữ nguyên Soulbound NFT.
- **Với Trường Đại học (Issuer — `/issuer`):** Hỗ trợ **đa trường đại học** (có thể đăng ký thêm trường mới on-chain); mỗi trường sở hữu **ví EVM/`did:ethr` riêng** và **mã chữ ký định danh bảo mật duy nhất** (`≥ 2` chữ cái & `≥ 2` chữ số) ràng buộc trên `IssuerRegistry` để chống giả mạo chéo giữa các trường, phát hành hàng loạt (`MAX_BATCH_SIZE = 100`), thu hồi không burn (`revoke`) và cấp lại nguyên tử khi sinh viên mất ví EOA (`reissue`).

---

## 2. Ba Đóng góp Học thuật & Kết quả Định lượng

| # | Đóng góp Học thuật | Kết quả Thực đo | Tài liệu & Mã nguồn |
| :-: | :--- | :--- | :--- |
| **1** | **Benchmark Gas (`ERC-721` vs `ERC721A` Soulbound — 10 cấu hình: `N = 1, 5, 10, 50, 100` × 2 Kịch bản)** | • **Kịch bản A** (cùng 1 sinh viên, `mintBatchSameRecipient`): `ERC721A` giảm **8.14% – 10.38%** từ lô `5` đến `100` (tiết kiệm `2,230,293` gas ở `N = 100`).<br>• **Kịch bản B** (`N` sinh viên khác nhau, `mintBatch`): chỉ giảm **0.11% – 0.26%** do mỗi ví mới đều tốn slot ownership riêng và dữ liệu neo (`vcHash`, `vcCid`, `metadataCid`) chiếm phần lớn gas. | [gas-benchmark.md](./docs/benchmarks/gas-benchmark.md)<br>[GasBenchmark.t.sol](./packages/contracts/test/benchmarks/GasBenchmark.t.sol) |
| **2** | **Phân tích Bề mặt Tấn công (STRIDE + 6 PoC tự động)** | **6/6 PoC tấn công Pass**: chặn giả mạo chữ ký QR (S), phát hiện sửa 1 byte ciphertext qua GCM AuthTag (T), phát hiện replay bằng đã thu hồi (R), chặn giải mã không có khóa `#k=` (I), từ chối Access Grant > 24h (D), và chặn tuyệt đối silent downgrade sang `did:key` (E). | [attack-surface-analysis.md](./docs/benchmarks/attack-surface-analysis.md)<br>[e2e/security-poc.test.mjs](./e2e/security-poc.test.mjs) |
| **3** | **Ma trận Tuân thủ Chuẩn W3C VC/DID & Đo Độ trễ Xác minh (`p95 < 5s`)** | • Đạt **11/12 tiêu chí `MUST` (91.7%)** theo W3C VC Data Model & W3C DID Core.<br>• Độ trễ xác minh 4 bước (30 lượt, 1-RPC `getVerificationSnapshot`): baseline tính toán **`p95 < 10 ms`**, xác minh live trên Anvil **`7–56 ms`** (vượt xa mục tiêu `< 5000 ms`). | [w3c-vc-compliance.md](./docs/benchmarks/w3c-vc-compliance.md)<br>[verification-latency.md](./docs/benchmarks/verification-latency.md)<br>[e2e/measure-latency.mjs](./e2e/measure-latency.mjs) |

---

## 3. Kiến trúc Hệ thống 4 Lớp & Lưu trữ Phi tập trung

```mermaid
flowchart TD
    subgraph L1["Lớp 1: Frontend & Ví SSI (apps/web-portal — Next.js 15)"]
        IssuerUI["(issuer) Cổng Trường ĐH<br/>Đa trường · Cấp bằng · Revoke / Reissue"]
        HolderUI["(holder) Ví SSI Sinh viên<br/>Tìm MSSV · QR PNG · ERC-4337 Social Recovery"]
        VerifierUI["(verifier) Cổng Nhà tuyển dụng<br/>Tải ảnh QR (jsQR) · Không cần ví Web3"]
    end

    subgraph L2["Lớp 2: W3C DID & Verifiable Credential (packages/ssi-core)"]
        DIDResolver["did:ethr Resolver<br/>(Chặn tuyệt đối did:key ở runtime)"]
        VCEngine["JWT-VC (ES256K-R) · Compact QR (~374B)<br/>Xác minh 4 bước (EOA + ERC-1271)"]
    end

    subgraph L3["Lớp 3: Lưu trữ Hybrid & Mã hóa (packages/storage-crypto + apps/pinning-service)"]
        AES["AES-256-GCM Client-side<br/>(Mã hóa PDF gốc, khóa không gửi server)"]
        PinService["pinning-service (Fastify v5)<br/>IPFS Proxy · Directory · Recovery · Grant 24h"]
        IPFS["IPFS (Pinata) hoặc .local-data/ipfs-store.json"]
    end

    subgraph L4["Lớp 4: Smart Contracts On-chain (Anvil 31337 / Polygon Amoy 80002)"]
        DIDReg["EthereumDIDRegistry (ERC-1056)"]
        IssuerReg["IssuerRegistry + AccessControl<br/>(address ↔ did:ethr ↔ signatureCode)"]
        SBT["AcademicCredential<br/>(ERC721A + ERC-5192 Soulbound + Reissue)"]
        AA["SocialRecoveryAccount + Factory<br/>(ERC-4337 + ERC-1271 + 2/3 Guardians)"]
    end

    IssuerUI --> VCEngine
    IssuerUI --> AES
    IssuerUI --> PinService
    HolderUI --> VCEngine
    HolderUI --> PinService
    VerifierUI --> VCEngine
    VerifierUI --> SBT

    VCEngine --> DIDResolver
    DIDResolver --> DIDReg
    VCEngine --> IssuerReg
    VCEngine --> AA
    AES --> PinService
    PinService --> IPFS
    PinService --> SBT
    PinService --> AA
    SBT --> IssuerReg
```

### Dự án lưu dữ liệu ở đâu? (Không dùng CSDL tập trung SQL/MongoDB)
Hệ thống tách dữ liệu theo **4 tầng lưu trữ** để loại bỏ điểm lỗi đơn (SPOF) và nguy cơ quản trị viên tự chỉnh sửa bằng cấp:

| Tầng lưu trữ | Vị trí thực tế | Dữ liệu lưu trữ |
| :--- | :--- | :--- |
| **1. Blockchain On-chain** *(Nguồn xác thực chính)* | Anvil local (`127.0.0.1:8545`, lưu bền vững tại `.local-data/anvil-state.json`) hoặc Polygon Amoy | Danh sách trường & mã chữ ký on-chain (`IssuerRegistry`), quyền sở hữu Soulbound NFT, `vcHash`, `vcCid`, `metadataCid`, trạng thái `isRevoked` (`AcademicCredential`), controller/delegate `did:ethr` (`EthereumDIDRegistry`). |
| **2. IPFS (Off-chain)** | Pinata IPFS (khi có `PINATA_JWT`) hoặc `.local-data/ipfs-store.json` (chế độ local) | Public Metadata JSON, W3C JWT-VC và bản mã ciphertext PDF (AES-256-GCM). |
| **3. IndexedDB trình duyệt** | `ed-blockchain-ssi-vault` ([vault.ts](./apps/web-portal/src/lib/vault.ts)) | Ví SSI cá nhân của sinh viên lưu cục bộ trên trình duyệt (mã hóa bằng khóa dẫn xuất EIP-712 + HKDF-SHA256, hỗ trợ backup `.vault.json`). |
| **4. Danh bạ cục bộ & Grant 24h** | `.local-data/directory-store.json` & RAM của `pinning-service` | Chỉ mục tra cứu nhanh danh sách trường/sinh viên cho demo local (không trả mã chữ ký trường ra API công khai) và Access Grant tạm thời có TTL ≤ 24h. |

> **Lưu ý bảo mật:** Toàn bộ file cục bộ nhạy cảm (`.env`, `apps/web-portal/.env.local`, `.local-data/`, `INSTITUTION_KEYS_README.md`) đều được loại trừ trong [.gitignore](./.gitignore) và **không commit/push lên GitHub**.

---

## 4. Các Luồng Nghiệp vụ Cốt lõi

### 4.1. Quản lý Đa Trường & Phát hành Bằng cấp (`/issuer`)
1. Hệ thống khởi tạo sẵn **4 trường đại học** trên Anvil (`Deploy.s.sol`), đồng thời cho phép **đăng ký thêm trường mới** trực tiếp trên `/issuer`.
2. Mỗi trường có **1 địa chỉ ví EVM/`did:ethr` riêng** và **1 mã chữ ký định danh duy nhất** (`4–16` ký tự chữ-số, bắt buộc ≥ 2 chữ cái & ≥ 2 chữ số) được kiểm tra và ràng buộc 1–1 on-chain trên `IssuerRegistry.registerIssuerWithCode`.
3. Khi phát hành bằng cấp, quản trị trường chọn đúng trường, nhập mã chữ ký xác nhận (ô mật khẩu, ẩn hoàn toàn trên UI & API), nhập thông tin sinh viên + MSSV:
   - Trình duyệt sinh khóa **AES-256-GCM** riêng để mã hóa tệp PDF gốc (khóa không rời khỏi trình duyệt).
   - Hệ thống ký **W3C JWT-VC (`ES256K-R`)** bằng khóa riêng của đúng trường đó, pin Metadata + VC lên IPFS và gọi `mintSingle` trên `AcademicCredential` để neo `keccak256(VC)` on-chain.

### 4.2. Tìm kiếm Sinh viên & Tạo ảnh Mã QR (`/holder`)
1. Người dùng chọn **Trường đại học** và tìm kiếm sinh viên theo **Họ tên** (không phân biệt dấu) hoặc **MSSV** (khởi tạo sẵn **10 sinh viên** `MSSV 1000–1009` chia đều cho 4 trường).
2. Chọn sinh viên → bấm mở khóa IndexedDB Vault & ký ECDSA tạo **Compact QR Presentation (Phương án B, `~374 bytes < 600B`)** chỉ gồm định vị on-chain (`chainId`, `contractAddress`, `tokenId`, `holderDid`, `nonce`, `issuedAt`, `holderSignature`).
3. Xuất ảnh **QR PNG sắc nét (`584×584`, `scale: 8`, `margin: 4`)** để tải về máy, sao chép JSON hoặc bấm chuyển thẳng sang `/verifier`.

### 4.3. Xác minh 4 Bước Bắt buộc & Tải ảnh QR (`/verifier`)
Nhà tuyển dụng mở `/verifier` (**không cần MetaMask**), **kéo-thả/tải ảnh mã QR (`.png`/`.jpg`/`.webp`)** (giải mã cục bộ tại trình duyệt qua `BarcodeDetector` / `jsQR` đa tỷ lệ), mở link `?qr=...` hoặc dán JSON. Hệ thống gọi 1-RPC `getVerificationSnapshot` và thực thi **4 bước bắt buộc**:
1. **Bước 1 (`ISSUER_DID_AND_REGISTRY`):** Kiểm tra ví trường đang `active` trên `IssuerRegistry`, xác thực `did:ethr` trên `EthereumDIDRegistry`, và **đối chiếu khớp mã chữ ký trường on-chain với mã trong VC** (chặn giả mạo chéo giữa các trường).
2. **Bước 2 (`VC_VP_SIGNATURES`):** Xác minh chữ ký mật mã của Trường trên JWT-VC và chữ ký sở hữu của Sinh viên trên Compact QR (hỗ trợ cả **EOA** lẫn **Smart Account ERC-4337** qua chuẩn **ERC-1271 `isValidSignature`**).
3. **Bước 3 (`ONCHAIN_HASH_BINDING`):** Tính lại `keccak256(canonical VC)` và so khớp tuyệt đối với `vcHash` neo on-chain.
4. **Bước 4 (`ONCHAIN_REVOCATION_STATUS`):** Kiểm tra `isRevoked(tokenId) == false` trên `AcademicCredential`.

### 4.4. Xem PDF Gốc (Access Grant 24h), Thu hồi (`revoke`) & 2 Cơ chế Khôi phục Ví
- **Access Grant 24h:** Sinh viên ký Access Grant (TTL ≤ 86400s, chống replay bằng nonce) gửi tới `pinning-service`; khóa giải mã AES truyền qua URL fragment `#k=...` (không gửi lên server) để trang `/verifier/pdf/[grantId]` tự giải mã cục bộ.
- **Thu hồi (`revoke`) & Cấp lại nguyên tử (`reissue` — cho ví EOA trên `/issuer`):** `revoke(tokenId, reasonHash)` đánh dấu `isRevoked = true` mà **không burn** token để bảo toàn lịch sử kiểm toán (chỉ trường đã cấp token hoặc Admin mới được thu hồi); khi sinh viên mất ví EOA, `reissue(...)` vừa thu hồi `oldTokenId` vừa cấp `newTokenId` sang ví mới trong **1 giao dịch nguyên tử** (QR cũ báo `REVOKED`, QR mới báo `VALID`).
- **Khôi phục Ví Phi tập trung (`ERC-4337 Account Abstraction` + `Social Recovery` — trên `/holder`):** Sinh viên có thể nâng cấp lên `SocialRecoveryAccount` (`CREATE2`, hỗ trợ `validateUserOp` ERC-4337 & `isValidSignature` ERC-1271) kèm **3 Guardians (ngưỡng 2/3)** và timelock chống thông đồng (`cancelRecovery`). Khi mất khóa, 2/3 Guardians phê duyệt đổi `owner → newOwner` ngay trên **cùng 1 địa chỉ Smart Account** → **giữ nguyên `tokenId`**, không cần nhờ nhà trường thu hồi/cấp lại (QR từ khóa cũ lập tức báo `INVALID` ở Bước 2, QR từ khóa mới báo `VALID`).

---

## 5. Cấu trúc Thư mục Monorepo

Quy tắc phụ thuộc một chiều (tránh circular dependency):

```text
shared-types ──▶ config ──▶ contracts (exports) ──▶ storage-crypto & ssi-core ──▶ apps/*
```

```text
ED-Blockchain/
├── apps/
│   ├── web-portal/              # Next.js 15 App Router: (issuer), (holder), (verifier), pdf/[grantId]
│   └── pinning-service/         # Fastify v5: IPFS proxy, Access Grant 24h, multi-university directory & issuance
├── packages/
│   ├── contracts/
│   │   ├── src/                 # EthereumDIDRegistry, IssuerRegistry, AcademicCredential, account/SocialRecoveryAccount (+Factory)
│   │   ├── test/                # IssuerRegistry, AcademicCredential, SocialRecoveryAccount, benchmarks/GasBenchmark.t.sol
│   │   ├── script/              # Deploy.s.sol (Anvil 31337 & Polygon Amoy 80002)
│   │   └── exports/             # Typed ABIs (viem) cho ssi-core, pinning-service, web-portal
│   ├── ssi-core/                # did:ethr resolver, JWT-VC (ES256K-R), Compact QR (EOA + ERC-1271), 4-step verifier
│   ├── storage-crypto/          # AES-256-GCM (Web Crypto API), URL fragment #k=..., IPFS client
│   ├── shared-types/            # Domain TypeScript types thuần (không import contracts/crypto)
│   └── config/                  # Zod env validation tách biệt client.ts & server.ts
├── e2e/
│   ├── seed-local-demo.mjs      # Seed idempotent 10 sinh viên (MSSV 1000–1009) cho 4 trường + verify live
│   ├── verify-recovery-e2e.mjs  # Kiểm thử E2E live cho reissue() nguyên tử & ERC-4337 Social Recovery (ERC-1271)
│   ├── security-poc.test.mjs    # 6 bài test PoC tự động theo mô hình STRIDE
│   └── measure-latency.mjs      # Benchmark độ trễ xác minh 30 lượt (p50/p95/max)
├── docs/
│   ├── architecture/adr/        # ADR-001 → ADR-005
│   ├── architecture/diagrams/   # Sequence Diagrams & sơ đồ kiến trúc
│   ├── benchmarks/              # Gas Benchmark, STRIDE, W3C Compliance, Latency, Security Audit
│   └── DEMO_SCRIPT.md           # Kịch bản demo bảo vệ 4 phút 30 giây
├── report/                      # Đề cương báo cáo 6 chương, bộ 10 câu Q&A, khung 14 slide
├── .github/workflows/ci.yml     # CI: lint, typecheck, unit tests, STRIDE PoC, latency, Foundry tests + Gas benchmark
├── .env.example                 # Mẫu biến môi trường
└── PROGRESS.md                  # Báo cáo tiến độ 8 tuần
```

---

## 6. Công nghệ Sử dụng (Tech Stack)

> 📖 **Xem giải thích chi tiết từng công nghệ (7 phần kèm dẫn chứng mã nguồn & bảng so sánh ôn bảo vệ):** [docs/TECH_STACK_README.md](./docs/TECH_STACK_README.md)

| Hạng mục | Công nghệ thực tế | Vai trò |
| :--- | :--- | :--- |
| **Monorepo** | `pnpm@9.15.0` workspaces (`corepack pnpm`), TypeScript `5.x` | Quản lý 8 workspace packages, đồng bộ types & ABIs |
| **Smart Contracts** | Solidity `^0.8.24`, **Foundry `v1.11.0`** (`forge`, `anvil`), `ERC721A v4.3.0`, OpenZeppelin `v5.1.0`, **ERC-4337 / ERC-1271** | Soulbound NFT, IssuerRegistry, SocialRecoveryAccount, Fuzz test & Gas Benchmark |
| **Blockchain** | **Anvil** (`31337`, có `--state` lưu bền vững), **Polygon Amoy** (`80002`) | Mạng EVM phát triển cục bộ và testnet mục tiêu |
| **DID & W3C VC** | `did:ethr` (`EthereumDIDRegistry`), JWT-VC (`ES256K-R`), `viem` | Định danh phi tập trung, ký/xác minh chứng chỉ & Compact QR |
| **Mã hóa & Lưu trữ** | Web Crypto API (**AES-256-GCM**, **HKDF-SHA256**), IPFS (Pinata / local JSON store) | Mã hóa PDF cục bộ và lưu trữ phi tập trung |
| **Backend Proxy** | **Fastify v5**, `@fastify/cors`, `tsx`, `zod` | Proxy IPFS, Access Grant 24h và Directory/Issuance cục bộ |
| **Frontend & QR** | **Next.js 15** (App Router), React 19, Tailwind CSS, `lucide-react`, `qrcode`, `jsqr`, IndexedDB | Giao diện 3 vai trò, tạo ảnh QR PNG & giải mã ảnh QR cục bộ |
| **Testing & CI** | Foundry Test, `node --test`, GitHub Actions | 45 bài test tự động + Live Recovery E2E + Latency + Gas Benchmark |

---

## 7. Hướng dẫn Cài đặt & Chạy thử (Quick Start)

### Yêu cầu môi trường
- **Node.js** `>= 20.x` (khuyến nghị `v24.x`)
- **pnpm** `>= 9.x` (hoặc dùng `corepack pnpm` có sẵn trong Node.js)
- **Foundry** (`forge`, `anvil`) — cài toàn cục qua [getfoundry.sh](https://getfoundry.sh) hoặc đặt binary cục bộ tại `.foundry/bin/`

### Bước 1: Cài đặt dependencies & thư viện Solidity
```bash
git clone https://github.com/yoshinokawai/Blockchain.git
cd Blockchain
corepack pnpm install
```

Cài 3 thư viện Solidity cho Foundry trong `packages/contracts/lib/`:
```bash
mkdir -p packages/contracts/lib
git clone --depth 1 --branch v1.9.6 https://github.com/foundry-rs/forge-std.git packages/contracts/lib/forge-std
git clone --depth 1 --branch v4.3.0 https://github.com/chiru-labs/ERC721A.git packages/contracts/lib/ERC721A
git clone --depth 1 --branch v5.1.0 https://github.com/OpenZeppelin/openzeppelin-contracts.git packages/contracts/lib/openzeppelin-contracts
```

### Bước 2: Cấu hình biến môi trường
Copy [.env.example](./.env.example) thành `.env` (root) và tạo `apps/web-portal/.env.local` (Next.js đọc biến `NEXT_PUBLIC_*` từ đây) với địa chỉ contract Anvil mặc định:

```env
NEXT_PUBLIC_CHAIN_ID=31337
NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545
NEXT_PUBLIC_FALLBACK_RPC_URL=
NEXT_PUBLIC_PINNING_SERVICE_URL=http://localhost:4000
NEXT_PUBLIC_IPFS_GATEWAY_URL=http://localhost:4000/ipfs
NEXT_PUBLIC_DID_REGISTRY_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3
NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS=0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
NEXT_PUBLIC_CREDENTIAL_CONTRACT_ADDRESS=0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0
NEXT_PUBLIC_ACCOUNT_FACTORY_ADDRESS=0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9
```

### Bước 3: Khởi chạy Local (Anvil có lưu bền vững + Deploy + Seed 10 sinh viên)

**Terminal 1 — Khởi chạy node Anvil (tự lưu trạng thái vào `.local-data/anvil-state.json`):**
```powershell
anvil --host 127.0.0.1 --port 8545 --chain-id 31337 --state .\.local-data\anvil-state.json --state-interval 5
```
*(Nếu dùng Foundry cài cục bộ trong dự án trên Windows, thay `anvil` bằng `.\.foundry\bin\anvil.exe` và `forge` bằng `.\.foundry\bin\forge.exe`).*

**Terminal 2 — Deploy 4 Smart Contract + đăng ký sẵn 4 trường đại học (chỉ cần chạy 1 lần đầu):**
```powershell
cd packages/contracts
$env:DEPLOYER_PRIVATE_KEY="0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
```

**Terminal 3 — Khởi chạy `pinning-service` (:4000) và `web-portal` (:3000):**
```powershell
$env:NEXT_PUBLIC_CHAIN_ID="31337"
$env:NEXT_PUBLIC_RPC_URL="http://127.0.0.1:8545"
$env:NEXT_PUBLIC_IPFS_GATEWAY_URL="http://localhost:4000/ipfs"
$env:NEXT_PUBLIC_DID_REGISTRY_ADDRESS="0x5FbDB2315678afecb367f032d93F642f64180aa3"
$env:NEXT_PUBLIC_ISSUER_REGISTRY_ADDRESS="0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512"
$env:NEXT_PUBLIC_CREDENTIAL_CONTRACT_ADDRESS="0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0"
$env:NEXT_PUBLIC_ACCOUNT_FACTORY_ADDRESS="0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9"
corepack pnpm --parallel --filter "./apps/*" dev
```

**Terminal 4 — Seed 10 sinh viên mặc định (`MSSV 1000–1009`) & tự kiểm thử xác minh 4 trường (chỉ cần chạy 1 lần đầu, an toàn khi chạy lại):**
```bash
node e2e/seed-local-demo.mjs
```

Sau khi khởi chạy, truy cập trình duyệt tại:
- **Trang chủ:** http://localhost:3000
- **Cổng Trường Đại học (Issuer):** http://localhost:3000/issuer
- **Ví SSI Sinh viên (Holder):** http://localhost:3000/holder
- **Cổng Nhà tuyển dụng (Verifier):** http://localhost:3000/verifier
- **Pinning Service Health:** http://localhost:4000/health

> *(Để reset toàn bộ dữ liệu local về trạng thái ban đầu, dừng Anvil/server, xóa thư mục `.local-data/` rồi chạy lại bước Deploy và Seed).*

---

## 8. Kiểm thử Tự động (45/45 Tests Pass)

```bash
# 1. Lint & Typecheck toàn bộ 7/7 workspace packages
corepack pnpm lint
corepack pnpm -r --if-present typecheck

# 2. Smart Contracts: 18/18 Foundry unit tests (gồm SocialRecoveryAccount), fuzz tests (256 runs) & Gas Benchmark
cd packages/contracts && forge test -vv

# 3. Unit tests các lớp Crypto, SSI (gồm ERC-1271) & Pinning/Directory (21/21 tests)
corepack pnpm --filter @ed-blockchain/storage-crypto test
corepack pnpm --filter @ed-blockchain/ssi-core test
corepack pnpm --filter @ed-blockchain/pinning-service test

# 4. Kiểm thử tấn công STRIDE (6/6 PoC), Đo độ trễ 30 lượt & E2E Khôi phục ví live
corepack pnpm test:security
corepack pnpm bench:latency
node e2e/verify-recovery-e2e.mjs

# 5. Build production cho Web Portal
corepack pnpm --filter @ed-blockchain/web-portal build
```

---

## 9. Tài liệu Kiến trúc (ADRs) & Phân công Nhóm

- **`ADR-001`:** [ERC721A + ERC-5192 Soulbound & Thu hồi không burn](./docs/architecture/adr/ADR-001-erc721a-soulbound-revocation.md)
- **`ADR-002`:** [Lưu trữ Hybrid (IPFS Public Metadata + AES-256-GCM PDF + Access Grant 24h)](./docs/architecture/adr/ADR-002-hybrid-storage-aes-access-grant.md)
- **`ADR-003`:** [`did:ethr` Key Rotation vs Re-issuance & Chặn `did:key` ở runtime](./docs/architecture/adr/ADR-003-did-ethr-key-rotation-vs-reissuance.md)
- **`ADR-004`:** [Browser SSI Vault bằng IndexedDB + EIP-712 + HKDF-SHA256](./docs/architecture/adr/ADR-004-browser-ssi-vault-eip712-hkdf.md)
- **`ADR-005`:** [ERC-4337 Account Abstraction & Social Recovery Wallet (ERC-1271)](./docs/architecture/adr/ADR-005-erc4337-social-recovery-wallet.md)

| Thành viên | Phạm vi phụ trách | Đóng góp học thuật chính |
| :--- | :--- | :--- |
| **TV1** | `packages/contracts`, `packages/config`, CI/CD | Benchmark Gas (`ERC-721` vs `ERC721A` — Kịch bản A & B), Audit Smart Contract |
| **TV2** | `packages/ssi-core`, `packages/storage-crypto`, `apps/pinning-service`, `packages/shared-types` | Phân tích bề mặt tấn công (STRIDE + 6 PoC) & Ma trận tuân thủ W3C VC/DID |
| **TV3** | `apps/web-portal`, `e2e/` | SSI Wallet (IndexedDB Vault), luồng QR (PNG + jsQR) & đo độ trễ xác minh (`< 5s`) |

---

## 10. Giới hạn Hiện tại & Hướng Phát triển

- **Giả định ví EOA (RFC 6979):** Dẫn xuất khóa IndexedDB từ EIP-712 yêu cầu chữ ký tất định; hệ thống hỗ trợ Export/Import `.vault.json` để phòng mất dữ liệu khi xóa cache trình duyệt.
- **Analog Hole trên Access Grant 24h:** Sau 24h liên kết tải ciphertext từ `pinning-service` hết hiệu lực, nhưng nếu người nhận đã sao lưu cục bộ cả ciphertext lẫn khóa `#k=...` trước đó thì vẫn có thể giải mã lại.
- **Hạ tầng Bundler / Paymaster cho ERC-4337:** `SocialRecoveryAccount` đã triển khai chuẩn `validateUserOp` (ERC-4337 v0.7), `isValidSignature` (ERC-1271) và Social Recovery 2/3 Guardians (chạy trực tiếp trên Anvil). Hướng mở rộng tiếp theo cho mạng thực tế (Polygon Amoy/Mainnet) là kết nối dịch vụ **Bundler + Paymaster** (như Pimlico/Alchemy) để tài trợ phí gas (gasless UX) cho sinh viên và các Guardian.
- **Selective Disclosure mức thuộc tính:** Mở rộng sang **Zero-Knowledge Proofs (BBS+ / zk-SNARKs)** để chứng minh điều kiện (vd: GPA ≥ 3.2) mà không tiết lộ giá trị chính xác.

---

## Giấy phép

Dự án phục vụ mục đích nghiên cứu và học thuật. Phát hành theo giấy phép **MIT License**.
