# Đề cương Báo cáo Kết thúc Chuyên đề Lập trình Blockchain

> **Tên đề tài:** Hệ thống Xác thực Danh tính và Bằng cấp trên Blockchain (*Digital Identity & Academic Credentials Verification System — ED-Blockchain*)
> **Nhóm thực hiện:** 3 thành viên (TV1 · TV2 · TV3)
> **Định hướng chấm điểm:** 60% chiều sâu học thuật (3 đóng góp định lượng) · 40% sản phẩm demo End-to-End (`< 5s` trên Polygon Amoy)

---

## Chương 1: Đặt vấn đề và Tổng quan Nghiên cứu
1.1. Bối cảnh thực tiễn và nhược điểm của quy trình xác minh bằng cấp truyền thống
1.2. Mục tiêu đề tài và 3 đóng góp học thuật cốt lõi
1.3. Cơ sở lý thuyết:
- Self-Sovereign Identity (SSI), W3C DID Core (`did:ethr` / ERC-1056) & W3C VC Data Model
- Chuẩn NFT `ERC-721`, tối ưu batch mint `ERC721A` và Soulbound Token (`ERC-5192`)
- Lưu trữ phi tập trung IPFS và mã hóa xác thực **AES-256-GCM** + **HKDF-SHA256**

## Chương 2: Phân tích và Thiết kế Kiến trúc Hệ thống 4 Lớp
2.1. Yêu cầu chức năng (Issuer, Holder, Verifier) và phi chức năng (`< 5s`, không lưu PII on-chain, không cần ví cho Verifier)
2.2. Kiến trúc tổng thể 4 lớp & Dependency Graph một chiều trong Monorepo *(trích từ `README.md`)*
2.3. Tổng hợp 4 Quyết định Kiến trúc cốt lõi (ADRs):
- `ADR-001`: `ERC721A` + `ERC-5192` Soulbound + `revoke` không burn & `reissue` nguyên tử
- `ADR-002`: Mô hình Hybrid IPFS + AES-256-GCM + Access Grant 24h không lộ khóa (`#k=...`)
- `ADR-003`: `did:ethr` delegate key rotation vs `re-issuance` khi mất ví, và **Compact QR Phương án B (~400B)**
- `ADR-004`: Ví SSI trên trình duyệt (IndexedDB Vault mã hóa từ EIP-712 + HKDF)
2.4. Thiết kế 3 Luồng nghiệp vụ chi tiết *(trích 3 Sequence Diagrams từ `docs/architecture/diagrams/sequence-diagrams.md`)*

## Chương 3: Triển khai Hệ thống
3.1. Lớp Smart Contract (`packages/contracts`): `EthereumDIDRegistry`, `IssuerRegistry`, `AcademicCredential` (Foundry, Polygon Amoy)
3.2. Lớp Lưu trữ & Mã hóa (`packages/storage-crypto` & `apps/pinning-service`): AES-256-GCM client-side, giới hạn 5MB chống spam Pinata, Access Grant 24h
3.3. Lớp W3C DID/VC (`packages/ssi-core`): `did:ethr` resolver, `JWT-VC`, `CompactQrPresentation`, quy trình xác minh 4 bước bắt buộc
3.4. Lớp Giao diện & Ví SSI (`apps/web-portal`): 3 Route Groups `(issuer)`, `(holder)`, `(verifier)`, Fallback RPC và trang giải mã PDF cục bộ `/verifier/pdf/[grantId]#k=...`

## Chương 4: Đánh giá Thực nghiệm và 3 Đóng góp Định lượng *(Trọng tâm 60%)*
4.1. **Đóng góp #1 — Benchmark Gas `ERC-721` vs `ERC721A` Soulbound (8 cấu hình):**
- Bảng số liệu & biểu đồ Kịch bản A (cùng 1 sinh viên) vs Kịch bản B (nhiều ví sinh viên khác nhau) *(trích `docs/benchmarks/gas-benchmark.md`)*
- Phân tích nguyên nhân từ kiến trúc `_packedOwnerships` của `ERC721A`
4.2. **Đóng góp #2 — Phân tích Bề mặt Tấn công STRIDE & Kiểm toán Bảo mật:**
- Ma trận STRIDE 6 nhóm tấn công + kết quả 6/6 PoC thực thi tự động (`e2e/security-poc.test.mjs`) *(trích `docs/benchmarks/attack-surface-analysis.md`)*
- Kết quả kiểm toán Smart Contract & Slither *(trích `docs/benchmarks/security-audit.md`)*
4.3. **Đóng góp #3 — Ma trận Tuân thủ Chuẩn W3C VC/DID & Đo Độ trễ Xác minh (`< 5s`):**
- Ma trận đánh giá tuân thủ W3C VC Data Model & W3C DID Core *(trích `docs/benchmarks/w3c-vc-compliance.md`)*
- Kết quả đo độ trễ 30 lượt (Cold vs Warm, `p50`, `p95`, `max`) trên Baseline Local & Polygon Amoy *(trích `docs/benchmarks/verification-latency.md`)*

## Chương 5: Thảo luận Giới hạn và Hướng Phát triển
5.1. Giới hạn thực tế đã kiểm chứng: biên lợi ích của `ERC721A` ở Kịch bản B, *Analog Hole* trên Access Grant 24h, giả định *RFC 6979* cho ví EOA, điểm tập trung duy nhất khi `reissue`
5.2. Hướng mở rộng: **ERC-4337 Account Abstraction + Social Recovery** và **Zero-Knowledge Proofs (BBS+ / zk-SNARKs)** cho Selective Disclosure cấp trường dữ liệu

## Chương 6: Kết luận
6.1. Tổng kết kết quả đạt được so với mục tiêu ban đầu
6.2. Tài liệu tham khảo (W3C VC 1.1/2.0, W3C DID Core, ERC-721A, ERC-5192, ERC-1056, NIST AES-GCM)
