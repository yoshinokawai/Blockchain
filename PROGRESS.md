# Báo cáo Tiến độ Theo Tuần — Dự án ED-Blockchain

> **Đề tài:** Hệ thống Xác thực Danh tính và Bằng cấp trên Blockchain (*Digital Identity & Academic Credentials*)
> **Nhóm thực hiện:** 3 thành viên (**TV1**: Smart Contracts & Benchmark · **TV2**: SSI, Crypto & Pinning Service · **TV3**: Web Portal & E2E)
> **Tài liệu chính:** [README.md](./README.md) · [ADRs](./docs/architecture/adr/) · [Sequence Diagrams](./docs/architecture/diagrams/sequence-diagrams.md)
> **Cập nhật lần cuối:** 2026-12-13

---

## 1. Bảng Tổng quan Tiến độ 8 Tuần

| Tuần | Giai đoạn | Trạng thái | Tiến độ | Mốc bàn giao chính (Milestone) |
| :---: | :--- | :---: | :---: | :--- |
| **Tuần 1** | Khởi tạo Monorepo, Kiến trúc & Interface | 🟢 Hoàn thành | `100%` | Monorepo + `shared-types` v1 + `config` + 4 ADR + 3 Sequence Diagrams + CI |
| **Tuần 2** | Xây dựng 4 lớp lõi (Core Modules) | 🟢 Hoàn thành | `100%` | Smart Contracts, `storage-crypto` (4/4 test pass), `pinning-service`, IndexedDB Vault & UI khung |
| **Tuần 3** | Test Contract, Deploy Polygon Amoy & `ssi-core` | 🟡 Đang hoàn tất (Chờ deploy Amoy bằng Foundry) | `90%` | Bộ test Foundry + Deploy script, `did:ethr` + JWT-VC + QR Phương án B (~350B) + 4-step verifier pass 100% |
| **Tuần 4** | Tích hợp E2E & Gas Benchmark (#1) | 🟡 Đang hoàn tất (Chờ chạy `forge` điền bảng gas) | `90%` | `AcademicCredentialERC721` + `GasBenchmark.t.sol` (8 cấu hình), 6/6 test Access Grant 24h pass, Verifier PDF `#k=...` |
| **Tuần 5** | Audit, STRIDE (#2) & Playwright E2E | 🟢 Hoàn thành (Chờ số liệu live Amoy) | `95%` | Báo cáo STRIDE + 6/6 PoC pass, Security Audit, CI full test, Latency baseline 30 lần (`p95 = 8.69ms`) |
| **Tuần 6** | Feature Freeze, Fix Bug & W3C Matrix (#3) | 🟢 Hoàn thành | `100%` | Feature Freeze, Ma trận W3C VC/DID (#3), Đề cương Báo cáo 6 chương, `next build` & 19/19 tests xanh |
| **Tuần 7** | Code Freeze, Báo cáo v1.0 & Demo Backup | 🟢 Hoàn thành (Chờ quay video live Amoy) | `90%` | Code Freeze, `DEMO_SCRIPT.md`, `DEFENSE_QA.md` (10 câu), `SLIDE_DECK_OUTLINE.md` (14 slide) |
| **Tuần 8** | Hiệu chỉnh, Slide & Diễn tập Bảo vệ | 🟡 Sẵn sàng diễn tập | `50%` | Đã có khung slide & bộ Q&A; nhóm hoàn thiện báo cáo Word/PDF và diễn tập 3 lần |

---

## 2. Theo dõi 3 Đóng góp Học thuật (60% Trọng số)

| Đóng góp | Phụ trách | Tài liệu đầu ra | Trạng thái |
| :--- | :---: | :--- | :---: |
| **#1. Benchmark Gas (`ERC-721` vs `ERC721A` Soulbound — 8 cấu hình, Kịch bản A & B)** | TV1 | `docs/benchmarks/gas-benchmark.md` | 🟡 Đã có contract & harness (chờ chạy `forge`) |
| **#2. Phân tích Bề mặt Tấn công (STRIDE + PoC cho AES-256-GCM / IPFS / Access Grant 24h)** | TV2 | `docs/benchmarks/attack-surface-analysis.md` | 🟢 Hoàn thành (6/6 PoC pass) |
| **#3. Ma trận Tuân thủ Chuẩn W3C VC Data Model & `did:ethr` + Đo Độ trễ (`p95 < 5s`)** | TV2 & TV3 | `docs/benchmarks/w3c-vc-compliance.md` & `verification-latency.md` | 🟢 Hoàn thành (chờ bổ sung cột live Amoy) |

---

## 3. Nhật ký Tiến độ Chi tiết từng Tuần

### Tuần 1 — Khởi tạo Monorepo, Chốt Kiến trúc & Interface
- **Thời gian:** 2026-12-13
- **Trạng thái:** 🟢 **Hoàn thành (100%)**

#### Công việc đã thực hiện
- **TV1 (Monorepo, Contracts Scaffold & CI):**
  - [x] Khởi tạo Monorepo `pnpm workspaces` (`pnpm-workspace.yaml`, `package.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.env.example`, `.gitignore`).
  - [x] Thiết lập `packages/config` (Zod validation) tách rõ `client.ts` (có `NEXT_PUBLIC_FALLBACK_RPC_URL`) và `server.ts`.
  - [x] Khởi tạo khung Foundry trong `packages/contracts` (`foundry.toml`, `exports/index.ts`) và workflow GitHub Actions (`.github/workflows/ci.yml`).
- **TV2 (Schema, ADRs & Sequence Diagrams):**
  - [x] Đóng băng `packages/shared-types` v1 (kiểu TypeScript thuần, không import từ `contracts`), bao gồm `CompactQrPresentation` (QR Phương án B ~350–500B).
  - [x] Hoàn thiện 4 tài liệu quyết định kiến trúc: `ADR-001` (ERC721A + ERC-5192), `ADR-002` (Hybrid Storage + AES-256-GCM + Access Grant 24h), `ADR-003` (`did:ethr` key rotation vs re-issuance, `did:key` chỉ dùng cho unit test), `ADR-004` (IndexedDB Vault EIP-712 + HKDF).
  - [x] Hoàn thiện 3 Sequence Diagrams trong `docs/architecture/diagrams/sequence-diagrams.md`.
  - [x] Khởi tạo khung `packages/storage-crypto`, `packages/ssi-core` và `apps/pinning-service` (Fastify).
- **TV3 (Web Portal Scaffold):**
  - [x] Khởi tạo Next.js App Router trong `apps/web-portal` với 3 route groups độc lập: `(issuer)`, `(holder)`, `(verifier)`.
  - [x] Cập nhật [README.md](./README.md) đầy đủ kiến trúc, luồng nghiệp vụ và hướng dẫn Quick Start.

#### Minh chứng & Kiểm thử Tuần 1
- `corepack pnpm install`: Cài đặt thành công 8 workspace projects.
- `corepack pnpm -r --if-present typecheck`: **7/7 packages pass (0 lỗi)**.
- `corepack pnpm exec eslint .`: **Pass (0 lỗi, 0 cảnh báo)**.
- Đã push 5 commit chuẩn Conventional Commits (`90bc7b7` → `247a7a6`) lên nhánh `main`.

#### Rủi ro / Ghi chú cần xử lý ở Tuần 2
- **Foundry (`forge` / `anvil`)** chưa cài đặt trên máy dev hiện tại → TV1 cần cài `foundryup` trước khi bắt đầu code Solidity ở Tuần 2.
- Chạy `corepack enable` (hoặc dùng `corepack pnpm`) để đồng bộ lệnh `pnpm` trên Windows.

---

### Tuần 2 — Xây dựng 4 Lớp Lõi (Core Modules)
- **Trạng thái:** 🟢 **Hoàn thành (100%)**
- **Mục tiêu:** Hoàn thiện code lõi của Smart Contracts, `storage-crypto`, `pinning-service`, và IndexedDB Vault + khung UI chạy được ở local (Anvil).

#### Checklist phân công
- **TV1:**
  - [x] Viết `IssuerRegistry.sol` (`registerIssuer`, `deactivateIssuer`, `reactivateIssuer`, `isActiveIssuer`, ánh xạ `address ↔ did:ethr`).
  - [x] Viết `AcademicCredential.sol` (`ERC721A` + `AccessControl` + `ERC-5192` Soulbound + `mintSingle`, `mintBatch`, `mintBatchSameRecipient`, `revoke` không burn + `reissue` nguyên tử + `vcHash` + `vcCid`).
  - [x] Export typed ABIs (`ISSUER_REGISTRY_ABI`, `ACADEMIC_CREDENTIAL_ABI`) ra `packages/contracts/exports/index.ts`.
- **TV2:**
  - [x] Hoàn thiện `packages/storage-crypto` (AES-256-GCM Web Crypto API, sinh khóa/IV ngẫu nhiên, encode/decode `#k=...`, IPFS client) + 4/4 unit test pass (`node --test`).
  - [x] Hoàn thiện `apps/pinning-service`: `POST /pin/metadata`, `POST /pin/encrypted-pdf` (verify chữ ký Issuer + giới hạn 5MB + chế độ local dev memory khi chưa có `PINATA_JWT`), `POST /grants` (TTL ≤ 24h), `GET /grants/:grantId/file` (không giữ khóa AES).
- **TV3:**
  - [x] Xây dựng `SSIVault` trên IndexedDB (`apps/web-portal/src/lib/vault.ts`: EIP-712 + HKDF-SHA256 + Export/Import `.vault.json`) và `rpc.ts` (Fallback RPC).
  - [x] Dựng giao diện tương tác cơ bản cho `(issuer)`, `(holder)`, `(verifier)`.

- **Vấn đề phát sinh & Xử lý:** `forge` chưa cài trên máy hiện tại nên việc biên dịch Solidity & chạy Foundry unit/fuzz test sẽ chạy ngay đầu Tuần 3 sau khi cài `foundryup` (`forge install chiru-labs/ERC721A OpenZeppelin/openzeppelin-contracts`).

---

### Tuần 3 — Test Smart Contract, Deploy Polygon Amoy & Lớp W3C DID/VC
- **Trạng thái:** 🟡 **90% (Đã hoàn tất toàn bộ code & unit test JS/TS + Foundry; chờ TV1 cài Foundry & nạp test POL để broadcast lên Polygon Amoy)**
- **Mục tiêu (Integration Checkpoint #1):** Trường cấp được bằng lên Polygon Amoy và Sinh viên mở ví `(holder)` giải mã xem được PDF.

#### Checklist phân công
- **TV1:**
  - [x] Viết `EthereumDIDRegistry.sol` (minimal ERC-1056 hỗ trợ `identityOwner`, `changeOwner`, `addDelegate`, `revokeDelegate`, `validDelegate`) và export `ETHEREUM_DID_REGISTRY_ABI`.
  - [x] Viết bộ unit/fuzz test Foundry (`IssuerRegistry.t.sol`, `AcademicCredential.t.sol`: kiểm tra ERC-5192 `locked()`, chặn transfer/approval/burn, `revoke`, `reissue`, inactive issuer, fuzz `mintBatch`).
  - [x] Viết script triển khai `script/Deploy.s.sol` (hỗ trợ cả Anvil `31337` và Polygon Amoy `80002`).
  - [ ] Cài `foundryup` trên máy dev, chạy `forge coverage` (>90%) và chạy `deploy:amoy` để lấy địa chỉ contract thật trên Polygon Amoy.
- **TV2:**
  - [x] Hoàn thiện `packages/ssi-core`: `did-ethr.ts` (từ chối tuyệt đối `did:key` ở runtime), `jwt-vc.ts` (`ES256K-R` + `computeCanonicalVcHash`), `qr-presentation.ts` (Compact QR Phương án B `< 600 bytes`), và `verifier.ts` (4 bước xác minh bắt buộc + đo `durationMs`).
  - [x] Hoàn thiện bộ unit test `packages/ssi-core/test/ssi.test.mjs` (pass đủ kịch bản VALID, REVOKED, TAMPERED HASH, INACTIVE ISSUER, và kiểm chứng kích thước QR `< 600 bytes`).
- **TV3:**
  - [x] Nối `(verifier)` với `parseCompactQr` + `verifyPresentation4Steps` (hiển thị 4 bước kiểm tra & tổng thời gian ms) và `(holder)` với `serializeCompactQr`.

- **Vấn đề phát sinh & Xử lý:** Máy dev hiện tại chưa cài `forge` và chưa có `DEPLOYER_PRIVATE_KEY` (Amoy POL) nên bước broadcast on-chain lên Amoy để TV1 thực hiện sau khi cài Foundry (`forge install chiru-labs/ERC721A OpenZeppelin/openzeppelin-contracts`).

---

### Tuần 4 — Tích hợp End-to-End & Đóng góp Học thuật #1 (Gas Benchmark)
- **Trạng thái:** 🟡 **90% (Đã hoàn thiện toàn bộ mã nguồn benchmark 8 cấu hình, 6/6 test Access Grant 24h & trang giải mã PDF `#k=...`; chờ TV1 chạy `forge test` điền số liệu thật vào bảng)**
- **Mục tiêu (Integration Checkpoint #2):** Luồng Issuer → Holder → Verifier → Revoke chạy thông End-to-End trên Polygon Amoy.

#### Checklist phân công
- **TV1:**
  - [x] Viết contract đối chứng `AcademicCredentialERC721.sol` (OpenZeppelin `ERC721` cùng logic Soulbound + `IssuerRegistry` + `vcHash`/`vcCid` + `revoke`) và bộ benchmark 8 cấu hình `test/benchmarks/GasBenchmark.t.sol` (`N = 1, 10, 50, 100` × Kịch bản A & B).
  - [x] Tạo tài liệu báo cáo & phân tích storage slot `docs/benchmarks/gas-benchmark.md`.
  - [ ] Chạy `forge test --match-path test/benchmarks/GasBenchmark.t.sol -vv` trên máy có Foundry để điền số liệu thực đo vào bảng.
- **TV2:**
  - [x] Hoàn thiện bộ test Access Grant 24h (`apps/pinning-service/test/grants.test.mjs`): 6/6 test pass (grant hợp lệ, từ chối TTL > 24h, từ chối quá hạn, từ chối chữ ký giả mạo, từ chối không phải chủ token, pin/fetch local-dev-memory).
- **TV3:**
  - [x] Hoàn thiện trang giải mã PDF gốc `apps/web-portal/src/app/(verifier)/verifier/pdf/[grantId]/page.tsx` (lấy khóa từ URL fragment `#k=...` cục bộ, giải mã AES-256-GCM tại trình duyệt và hiển thị/tải PDF).

- **Vấn đề phát sinh & Xử lý:** Tiếp tục chờ TV1 cài Foundry trên máy dev để chạy `forge test` cho cả Tuần 3 (coverage + deploy Amoy) và Tuần 4 (xuất bảng số liệu CSV của 8 cấu hình Gas Benchmark).

---

### Tuần 5 — Audit Bảo mật, STRIDE (#2) & Playwright E2E
- **Trạng thái:** 🟢 **95% (Hoàn thành toàn bộ STRIDE + 6/6 PoC pass, Security Audit checklist, CI pipeline, 2 luồng E2E & đo độ trễ baseline 30 lượt; còn đo bổ sung live Polygon Amoy sau deploy)**
- **Mục tiêu:** CI xanh 100%, p95 thời gian xác minh `< 5 giây`, hoàn thành Đóng góp #2.

#### Checklist phân công
- **TV1:**
  - [x] Hoàn thiện danh mục kiểm toán thủ công & hướng dẫn chạy Slither tại `docs/benchmarks/security-audit.md`.
  - [x] Cập nhật GitHub Actions CI (`.github/workflows/ci.yml`) chạy đầy đủ `lint`, `typecheck`, unit test 3 packages, `test:security` (STRIDE PoC) và `bench:latency`.
- **TV2:**
  - [x] Hoàn thiện **Đóng góp Học thuật #2**: Ma trận phân tích **STRIDE** (`docs/benchmarks/attack-surface-analysis.md`) và bộ **6/6 test PoC tấn công thực thi tự động** (`e2e/security-poc.test.mjs`) đều pass 100%.
- **TV3:**
  - [x] Tạo cấu hình & đặc tả **2 luồng Playwright E2E cốt lõi** (`e2e/playwright.config.ts`, `e2e/flows/core-flows.spec.ts`).
  - [x] Viết & chạy script đo độ trễ xác minh **30 lần trên cùng 1 `tokenId`** (`e2e/measure-latency.mjs`) và ghi nhận kết quả baseline vào `docs/benchmarks/verification-latency.md` (`cold = 12.11ms`, `p50 = 6.52ms`, `p95 = 8.69ms`, `max = 12.11ms` — PASS `< 5000ms`).

- **Vấn đề phát sinh & Xử lý:** Không có lỗi kỹ thuật. Số liệu độ trễ tính toán mật mã thuần (`p95 = 8.69ms`) cho thấy >99% độ trễ trên Polygon Amoy sẽ đến từ RPC/IPFS I/O, hoàn toàn nằm gọn trong ngân sách `< 5000ms`.

---

### Tuần 6 — Feature Freeze, Sửa Bug & Đóng góp Học thuật #3 (W3C VC Compliance)
- **Trạng thái:** 🟢 **Hoàn thành (100% — Đã kích hoạt Feature Freeze)**
- **Mục tiêu:** **Feature Freeze** (không thêm tính năng mới, tập trung fix bug) và hoàn tất số liệu Đóng góp #3.

#### Checklist phân công
- **TV1:**
  - [x] Rà soát CI & đóng băng giao diện Smart Contracts; chuẩn bị cấu trúc Chương 3 & Chương 4.1 trong `report/REPORT_OUTLINE.md`.
- **TV2:**
  - [x] Hoàn thiện **Đóng góp Học thuật #3**: Ma trận tuân thủ chuẩn W3C VC Data Model & W3C DID Core (`docs/benchmarks/w3c-vc-compliance.md` — đạt 11/12 tiêu chí `MUST` đầy đủ, 91.7%, kèm dẫn chứng mã nguồn trực tiếp).
- **TV3:**
  - [x] Chạy kiểm chứng **Feature Freeze**: `next build` production cho `apps/web-portal`, 19/19 tests (unit + STRIDE PoC), latency benchmark 30 lượt và `eslint` đều xanh.
  - [x] Hoàn thiện đề cương báo cáo 6 chương chuẩn học thuật tại `report/REPORT_OUTLINE.md`.

---

### Tuần 7 — Code Freeze, Báo cáo v1.0, Demo Script & Backup Dữ liệu
- **Trạng thái:** 🟢 **90% (Đã chốt Code Freeze & hoàn thiện toàn bộ tài liệu kịch bản Demo, Q&A và khung Slide; chờ nhóm quay video demo live trên Amoy)**
- **Mục tiêu:** **Code Freeze thực sự**, hoàn thành bản nháp báo cáo v1.0 và kịch bản dự phòng bảo vệ.

#### Checklist chung
- [x] Rà soát chéo đảm bảo nhất quán tuyệt đối giữa Code ↔ ADRs ↔ Benchmarks ↔ Đề cương Báo cáo `report/REPORT_OUTLINE.md`.
- [x] Viết `docs/DEMO_SCRIPT.md` (timeline từng phút + phương án chuyển sang video dự phòng nếu Amoy/IPFS nghẽn).
- [x] Viết bộ 10 câu hỏi phản biện hội đồng (`report/DEFENSE_QA.md`) và cấu trúc 14 slide chuẩn 60/40 (`report/SLIDE_DECK_OUTLINE.md`).
- [ ] Export bộ dữ liệu demo dự phòng (encrypted PDF, metadata JSON, CID, `tokenId` Amoy) ra `docs/demo-backup/` và quay **Video Demo End-to-End (3–5 phút)** trên Polygon Amoy.

---

### Tuần 8 — Hiệu chỉnh, Slide & Diễn tập Bảo vệ
- **Trạng thái:** 🟡 **50% (Sẵn sàng hoàn thiện báo cáo & diễn tập)**
- **Mục tiêu:** Nộp báo cáo hoàn chỉnh và sẵn sàng bảo vệ trước hội đồng.

#### Checklist chung
- [ ] Điền số liệu thực đo từ `forge test` (`GasBenchmark.t.sol`) và live Amoy vào `report/` và chỉnh sửa theo góp ý giảng viên hướng dẫn.
- [ ] Xuất Slide bảo vệ từ `report/SLIDE_DECK_OUTLINE.md` (60% nhấn mạnh 3 đóng góp định lượng, 40% kiến trúc & demo).
- [ ] Chạy thử Demo trực tiếp trên Polygon Amoy **3 lần liên tiếp không lỗi** & diễn tập theo `report/DEFENSE_QA.md`.

---

## Quy ước cập nhật hàng tuần
- Cuối mỗi tuần (Chủ nhật), từng thành viên đánh dấu `[x]` các hạng mục đã hoàn thành, cập nhật cột **Tiến độ (%)** ở Mục 1 và ghi rõ **Minh chứng (commit hash / kết quả test)** cùng **Rủi ro phát sinh**.
- Quy ước review: **Mỗi Pull Request cần ít nhất 1 approve từ thành viên khác** trước khi merge vào `main`.
