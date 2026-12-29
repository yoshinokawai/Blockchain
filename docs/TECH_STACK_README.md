# Giải thích Chi tiết Các Công nghệ trong Dự án ED-Blockchain

> Tài liệu phân tích toàn bộ hệ sinh thái công nghệ thực tế được sử dụng trong **ED-Blockchain** (*Hệ thống Xác thực Danh tính và Bằng cấp trên Blockchain*), chia thành **7 phần** theo đúng kiến trúc 4 lớp và quy trình kỹ thuật.
> Mỗi công nghệ đều trình bày rõ: **(1) Bản chất & Vai trò**, **(2) Ứng dụng & File mã nguồn thực tế**, và **(3) Lý do lựa chọn so với phương án thay thế**.

## Mục lục
- [Bản đồ Công nghệ theo 4 Lớp](#bản-đồ-công-nghệ-theo-4-lớp)
- [Phần 1: Nền tảng Blockchain & Smart Contracts (Lớp 4)](#phần-1-nền-tảng-blockchain--smart-contracts-lớp-4)
- [Phần 2: Định danh Phi tập trung & Chứng chỉ Số — W3C SSI (Lớp 2)](#phần-2-định-danh-phi-tập-trung--chứng-chỉ-số--w3c-ssi-lớp-2)
- [Phần 3: Mật mã học, Lưu trữ Hybrid & Quyền riêng tư (Lớp 3)](#phần-3-mật-mã-học-lưu-trữ-hybrid--quyền-riêng-tư-lớp-3)
- [Phần 4: Tương tác Blockchain & Backend Proxy (`apps/pinning-service`)](#phần-4-tương-tác-blockchain--backend-proxy-appspinning-service)
- [Phần 5: Giao diện Web Portal, Ví Trình duyệt & Xử lý QR (`apps/web-portal`)](#phần-5-giao-diện-web-portal-ví-trình-duyệt--xử-lý-qr-appsweb-portal)
- [Phần 6: Kiến trúc Monorepo, Chất lượng Mã & Kiểm thử / CI](#phần-6-kiến-trúc-monorepo-chất-lượng-mã--kiểm-thử--ci)
- [Phần 7: Bảng So sánh Lựa chọn Công nghệ (Ôn tập Bảo vệ Q&A)](#phần-7-bảng-so-sánh-lựa-chọn-công-nghệ-ôn-tập-bảo-vệ-qa)

---

## Bản đồ Công nghệ theo 4 Lớp

```mermaid
flowchart TB
    L1["Lớp 1 · Web Portal & Ví SSI<br/>Next.js 15 · React 19 · Tailwind CSS + CVA · IndexedDB · qrcode · jsQR / BarcodeDetector"]
    L2["Lớp 2 · W3C DID & Verifiable Credentials<br/>did:ethr (ERC-1056) · JWT-VC (ES256K-R) · Compact QR (~374B) · 4-Step Verifier (EOA + ERC-1271)"]
    L3["Lớp 3 · Mật mã & Lưu trữ Off-chain<br/>Web Crypto API (AES-256-GCM, HKDF-SHA256) · EIP-712 · IPFS/Pinata · Fastify v5 · Zod · Access Grant 24h"]
    L4["Lớp 4 · Blockchain & Smart Contracts<br/>EVM (Anvil / Polygon Amoy) · Solidity 0.8.24 · Foundry · ERC721A · ERC-5192 · OpenZeppelin · ERC-4337"]
    Tool["Hạ tầng Phát triển & Kiểm thử<br/>pnpm Workspaces · TypeScript Strict · viem · ESLint 9 · node --test · GitHub Actions"]

    L1 --> L2 --> L3 --> L4
    Tool -.-> L1
    Tool -.-> L2
    Tool -.-> L3
    Tool -.-> L4
```

---

## Phần 1: Nền tảng Blockchain & Smart Contracts (Lớp 4)

### 1.1. Hệ sinh thái EVM — Anvil Local (`31337`) & Polygon Amoy (`80002`)
- **Bản chất:** Máy ảo Ethereum (EVM) cho phép triển khai cùng một mã nguồn Smart Contract Solidity lên cả mạng cục bộ lẫn các mạng công khai tương thích Ethereum.
- **Ứng dụng trong dự án:**
  - **Anvil (`chainId: 31337`):** Node EVM cục bộ siêu nhanh dùng cho phát triển và demo, bật cờ `--state .local-data/anvil-state.json --state-interval 5` để lưu bền vững toàn bộ trạng thái blockchain qua các lần khởi động lại.
  - **Polygon Amoy (`chainId: 80002`):** Mạng Testnet chính thức của Polygon (cấu hình tại [networks.ts](../packages/config/src/networks.ts) và [foundry.toml](../packages/contracts/foundry.toml)).
- **Lý do chọn:** Phí gas rất thấp (phù hợp kịch bản nhà trường phát hành hàng trăm bằng mỗi đợt tốt nghiệp), tốc độ chốt khối nhanh (~2 giây) đảm bảo ngân sách xác minh `< 5 giây`, và dễ xin test POL từ faucet.

### 1.2. Solidity `^0.8.24` (EVM `cancun`, Optimizer `200 runs`)
- **Bản chất:** Ngôn ngữ lập trình hợp đồng thông minh chuẩn mực nhất của hệ sinh thái EVM.
- **Ứng dụng trong dự án:** Toàn bộ 6 hợp đồng trong `packages/contracts/src/` sử dụng Solidity `0.8.24` kèm **Custom Errors** (`revert InvalidSignatureCode(...)`, `revert SoulboundTransferBlocked()`, `revert UnauthorizedRevoker(...)`) và vòng lặp `unchecked { ++i; }`.
- **Lý do chọn:** Solidity `0.8.x` tự động chống tràn số học (overflow/underflow); Custom Errors tiết kiệm đáng kể gas deploy và gas revert so với `require(..., "string")`.

### 1.3. Foundry `v1.11.0` (`forge`, `anvil`, `cast`, `forge-std v1.9.6`)
- **Bản chất:** Bộ công cụ phát triển, biên dịch, kiểm thử và triển khai Smart Contract viết bằng Rust.
- **Ứng dụng trong dự án:**
  - Biên dịch & chạy 18 bài test ([IssuerRegistry.t.sol](../packages/contracts/test/IssuerRegistry.t.sol), [AcademicCredential.t.sol](../packages/contracts/test/AcademicCredential.t.sol), [SocialRecoveryAccount.t.sol](../packages/contracts/test/SocialRecoveryAccount.t.sol)).
  - **Fuzz Testing (256 runs)** cho hàm `mintBatch` với kích thước lô ngẫu nhiên.
  - **Đo Benchmark Gas** 10 cấu hình trong [GasBenchmark.t.sol](../packages/contracts/test/benchmarks/GasBenchmark.t.sol).
  - Triển khai bằng script Solidity ([Deploy.s.sol](../packages/contracts/script/Deploy.s.sol)).
- **Lý do chọn (so với Hardhat):** Tốc độ biên dịch và chạy test nhanh gấp nhiều lần (viết bằng Rust, chạy test trực tiếp trong EVM), viết test bằng chính Solidity không cần chuyển ngữ cảnh sang JS, và tích hợp sẵn fuzzing + gas snapshot.

### 1.4. Chuẩn `ERC721A v4.3.0` (Chiru Labs) vs `ERC-721` tiêu chuẩn
- **Bản chất:** Biến thể tối ưu gas của chuẩn NFT ERC-721; khi mint liên tiếp `N` token cho cùng một địa chỉ (`_mint(recipient, N)`), `ERC721A` chỉ ghi **1 storage slot** quyền sở hữu ở `startTokenId` thay vì ghi `N` slot riêng biệt.
- **Ứng dụng trong dự án:** [AcademicCredential.sol](../packages/contracts/src/AcademicCredential.sol) kế thừa `ERC721A` (`_startTokenId() = 1` để `tokenId = 0` không bao giờ hợp lệ), đối chứng công bằng với [AcademicCredentialERC721.sol](../packages/contracts/src/benchmarks/AcademicCredentialERC721.sol) dùng OpenZeppelin `ERC721`.
- **Phát hiện học thuật quan trọng (từ Benchmark thực đo):**
  - *Kịch bản A* (cấp nhiều chứng chỉ cho cùng 1 sinh viên — bằng tốt nghiệp + bảng điểm + chứng chỉ): `ERC721A` tiết kiệm **8.14% – 10.38%** tổng gas (giảm `2,230,293` gas ở lô `100`).
  - *Kịch bản B* (cấp cho `N` ví sinh viên khác nhau): chỉ tiết kiệm **0.11% – 0.26%** vì mỗi lần đổi địa chỉ nhận vẫn phải ghi slot sở hữu riêng và chi phí lưu `vcHash`/`vcCid`/`metadataCid` chiếm tỷ trọng lớn.

### 1.5. Chuẩn `ERC-5192` (Minimal Soulbound NFT) & Thu hồi Không Burn
- **Bản chất:** Chuẩn giao diện tối giản (`interfaceId = 0xb45a3c0e`) biểu thị token bị khóa chuyển nhượng vĩnh viễn (`locked(tokenId) == true` và sự kiện `Locked(tokenId)`).
- **Ứng dụng trong dự án:** [IERC5192.sol](../packages/contracts/src/interfaces/IERC5192.sol) và [AcademicCredential.sol](../packages/contracts/src/AcademicCredential.sol). Mọi hành vi `transferFrom`, `approve`, `setApprovalForAll` và `burn` đều bị chặn trong `_beforeTokenTransfers` (chỉ cho phép `from == address(0)` khi mint).
- **Lý do chọn:** Bằng cấp gắn chặt với danh tính cá nhân nên không thể mua bán/chuyển nhượng; khi thu hồi (`revoke`), hệ thống đánh dấu `isRevoked = true` kèm `revokedAt` và `reasonHash` thay vì burn token để **bảo toàn lịch sử kiểm toán minh bạch** (xem [ADR-001](./architecture/adr/ADR-001-erc721a-soulbound-revocation.md)).

### 1.6. OpenZeppelin Contracts `v5.1.0`
- **Bản chất:** Thư viện Smart Contract tiêu chuẩn công nghiệp đã qua kiểm toán bảo mật rộng rãi.
- **Ứng dụng trong dự án:**
  - `AccessControl`: Phân quyền rõ ràng giữa `DEFAULT_ADMIN_ROLE` (quản trị hệ thống), `ISSUER_ROLE` (phát hành bằng) và `REVOKER_ROLE` (thu hồi/cấp lại bằng do chính trường mình phát hành).
  - `ECDSA` & `MessageHashUtils`: Phục hồi địa chỉ người ký EIP-191 an toàn (`tryRecover` chống revert với chữ ký dị dạng).
  - `IERC1271` & `IERC721Receiver`: Hỗ trợ xác minh chữ ký Smart Contract Wallet và nhận NFT an toàn.

### 1.7. `ERC-4337` Account Abstraction + Social Recovery (`M-of-N`) + `CREATE2` + `ERC-1271`
- **Bản chất:**
  - **ERC-4337:** Cho phép ví người dùng là một Smart Contract (`validateUserOp`) thay vì khóa EOA đơn lẻ.
  - **Social Recovery (`M-of-N` + Timelock):** Cho phép nhóm người bảo hộ (ví dụ `2/3` gồm Gia đình, Bạn bè, Thiết bị dự phòng) bỏ phiếu đổi khóa `owner` trên chính địa chỉ ví đó sau thời gian trễ (`recoveryDelay`), đồng thời chủ ví thật có quyền gọi `cancelRecovery()` nếu phát hiện thông đồng.
  - **CREATE2 Factory:** Sinh địa chỉ Smart Account tất định từ `(owner, guardians, threshold, salt)`.
  - **ERC-1271 (`isValidSignature`):** Chuẩn cho phép ứng dụng bên ngoài hỏi hợp đồng ví *"chữ ký này có hợp lệ với chủ sở hữu hiện tại của ví không?"* (trả magic value `0x1626ba7e`).
- **Ứng dụng trong dự án:** [SocialRecoveryAccount.sol](../packages/contracts/src/account/SocialRecoveryAccount.sol), [SocialRecoveryAccountFactory.sol](../packages/contracts/src/account/SocialRecoveryAccountFactory.sol), và [ADR-005](./architecture/adr/ADR-005-erc4337-social-recovery-wallet.md).
- **Lý do chọn:** Giải quyết triệt để bài toán **mất khóa với Soulbound NFT** — sinh viên giữ nguyên `tokenId` và địa chỉ ví mà không cần phụ thuộc vào nhà trường gọi `reissue()`.

---

## Phần 2: Định danh Phi tập trung & Chứng chỉ Số — W3C SSI (Lớp 2)

### 2.1. W3C DID (`did:ethr` / `ERC-1056 EthereumDIDRegistry`)
- **Bản chất:** Mã định danh phi tập trung (Decentralized Identifier) chuẩn W3C ánh xạ trực tiếp tới tài khoản Ethereum (`did:ethr:anvil:0x...` hoặc `did:ethr:amoy:0x...`), hỗ trợ tách biệt *Root Identity* và *Delegate Signing Key*.
- **Ứng dụng trong dự án:** [EthereumDIDRegistry.sol](../packages/contracts/src/EthereumDIDRegistry.sol) và [did-ethr.ts](../packages/ssi-core/src/did-ethr.ts).
- **Quyết định bảo mật quan trọng (ADR-003 & STRIDE-E):** Hệ thống **chặn tuyệt đối `did:key` ở runtime** (chỉ cho phép trong unit test nội bộ), ngăn chặn lỗ hổng hạ cấp im lặng (*silent downgrade*) khiến kẻ tấn công né kiểm tra trên chuỗi.

### 2.2. W3C Verifiable Credentials (`JWT-VC`, `ES256K-R`) & Canonical JSON Hashing
- **Bản chất:** Biểu diễn chứng chỉ học thuật theo mô hình dữ liệu chuẩn W3C (`@context`, `type`, `issuer`, `credentialSubject`, `issuanceDate`) đóng gói gọn nhẹ dạng JWT ký bằng khóa secp256k1 (EIP-191).
- **Ứng dụng trong dự án:** [jwt-vc.ts](../packages/ssi-core/src/jwt-vc.ts) triển khai `issueJwtVc`, `verifyJwtVcSignature` và `computeCanonicalVcHash` (sắp xếp đệ quy toàn bộ key JSON theo thứ tự từ điển trước khi băm `keccak256`).
- **Lý do chọn:** Đảm bảo tính tất định 100% khi so khớp `keccak256(VC)` ở Bước 3 với `vcHash` neo trên `AcademicCredential.sol`, bất kể thứ tự thuộc tính JSON khi serialize/deserialize.

### 2.3. Compact QR Presentation (Phương án B `~374 bytes`) & 1-RPC `getVerificationSnapshot`
- **Bản chất:** Thay vì nhét toàn bộ chuỗi JWT-VC (~1.5–2 KB, rất dày và khó quét) vào mã QR, QR rút gọn chỉ chứa con trỏ on-chain + `nonce` + chữ ký ECDSA của sinh viên (`~374 bytes < 600B`).
- **Ứng dụng trong dự án:** [qr-presentation.ts](../packages/ssi-core/src/qr-presentation.ts) và hàm view gộp `getVerificationSnapshot(tokenId)` trong [AcademicCredential.sol](../packages/contracts/src/AcademicCredential.sol) (trả về đồng thời `owner`, `credential`, `issuerActive`, `revocation` chỉ trong **1 lần gọi RPC**).
- **Lý do chọn:** Giảm 60–75% độ trễ mạng RPC so với gọi tuần tự 4 hàm on-chain và giúp mã QR thưa, quét mượt từ khoảng cách 20–30 cm mà vẫn phi tập trung (không cần lưu VP trên server).

### 2.4. Ràng buộc Mã Chữ ký Trường On-chain (`IssuerRegistry.registerIssuerWithCode`)
- **Bản chất:** Cơ chế chống giả mạo 2 lớp kết hợp giữa **mã định danh duy nhất của trường** (`4–16` ký tự chữ-số, tối thiểu 2 chữ cái & 2 chữ số, lưu duy nhất trên `IssuerRegistry`) và **chữ ký mật mã ECDSA** của ví trường.
- **Ứng dụng trong dự án:** [IssuerRegistry.sol](../packages/contracts/src/IssuerRegistry.sol) và Bước 1 trong [verifier.ts](../packages/ssi-core/src/verifier.ts).
- **Lý do chọn:** Ngay cả khi một trường khác có tài khoản active trên chuỗi cố tình khai báo tên/mã của trường khác trong VC, Bước 1 đối chiếu với `getIssuerSignatureCode(snapshot.issuer)` sẽ lập tức bác bỏ (`INVALID`).

---

## Phần 3: Mật mã học, Lưu trữ Hybrid & Quyền riêng tư (Lớp 3)

### 3.1. Web Crypto API — `AES-256-GCM` & `HKDF-SHA256`
- **Bản chất:** API mật mã chuẩn tích hợp sẵn trong mọi trình duyệt hiện đại và Node.js (`crypto.subtle`), chạy bằng mã máy tối ưu (hardware-accelerated AES-NI).
  - **AES-256-GCM:** Mã hóa đối xứng có xác thực (AEAD) với khóa 256-bit, IV ngẫu nhiên 12-byte và AuthTag 128-bit. Chỉ cần sửa sai **1 byte** ciphertext là giải mã lập tức báo lỗi.
  - **HKDF-SHA256:** Thuật toán dẫn xuất khóa mật mã an toàn có salt & info phân tách miền ứng dụng.
- **Ứng dụng trong dự án:** [aes.ts](../packages/storage-crypto/src/aes.ts) (mã hóa/giải mã tệp PDF gốc) và [vault.ts](../apps/web-portal/src/lib/vault.ts) (dẫn xuất Master Key bảo vệ IndexedDB Vault).
- **Lý do chọn:** Không phụ thuộc thư viện mật mã JS bên thứ ba (giảm bề mặt tấn công supply-chain), đồng nhất giữa trình duyệt và Node.js, và chống giả mạo bản mã nguyên bản nhờ GCM AuthTag.

### 3.2. Chuẩn `EIP-712` + `RFC 6979` (Khóa Ví SSI Trình duyệt)
- **Bản chất:** Ký dữ liệu có cấu trúc (Typed Structured Data — EIP-712) với chữ ký ECDSA tất định (RFC 6979: cùng 1 ví ký cùng 1 thông điệp luôn ra cùng 1 chữ ký).
- **Ứng dụng trong dự án:** [vault.ts](../apps/web-portal/src/lib/vault.ts) dùng chữ ký mở khóa làm đầu vào cho `HKDF-SHA256` sinh Master Key chỉ tồn tại trong RAM, không bao giờ lưu ra đĩa (xem [ADR-004](./architecture/adr/ADR-004-browser-ssi-vault-eip712-hkdf.md)).

### 3.3. IPFS (Pinata API & Local Persistence `.local-data/ipfs-store.json`)
- **Bản chất:** Hệ thống tệp liên hành tinh định địa chỉ theo nội dung (Content-Addressed Storage) — mỗi tệp có một mã băm CID duy nhất; sửa nội dung sẽ đổi CID.
- **Ứng dụng trong dự án:** [ipfs.ts](../packages/storage-crypto/src/ipfs.ts) và [pin-store.ts](../apps/pinning-service/src/pin-store.ts). Áp dụng mô hình **Hybrid Storage**: Metadata công khai & JWT-VC lưu dạng JSON công khai; tệp PDF gốc luôn được mã hóa `AES-256-GCM` trước khi pin. Khi không cấu hình `PINATA_JWT`, tự động chạy chế độ cục bộ lưu bền vững tại `.local-data/ipfs-store.json`.
- **Lý do chọn:** Không lưu file nặng lên blockchain (tốn cực nhiều gas), vẫn đảm bảo tính bất biến nhờ CID và tách biệt rõ dữ liệu công khai với dữ liệu nhạy cảm (xem [ADR-002](./architecture/adr/ADR-002-hybrid-storage-aes-access-grant.md)).

### 3.4. Zero-Knowledge Access Grant 24h & URL Fragment `#k=...`
- **Bản chất:** Theo đặc tả HTTP (RFC 3986), phần URL fragment đứng sau dấu `#` **chỉ tồn tại trên trình duyệt và tuyệt đối không được gửi trong HTTP request lên server**.
- **Ứng dụng trong dự án:** [grants.ts](../apps/pinning-service/src/grants.ts) quản lý quyền tải ciphertext PDF tạm thời (TTL tối đa `86400s` = 24 giờ, chống replay bằng `usedNonces`, kiểm tra `ownerOf` on-chain); [usePdfGrant.ts](../apps/web-portal/src/hooks/usePdfGrant.ts) đọc `#k=...` cục bộ để giải mã PDF ngay trên trình duyệt nhà tuyển dụng.
- **Lý do chọn:** Đạt tính chất **Zero-Knowledge Server** — ngay cả khi máy chủ `pinning-service` bị xâm nhập hoàn toàn, kẻ tấn công cũng chỉ thấy bản mã ciphertext mà không thể giải mã tệp PDF gốc.

---

## Phần 4: Tương tác Blockchain & Backend Proxy (`apps/pinning-service`)

### 4.1. `viem` (`v2.22+`)
- **Bản chất:** Thư viện TypeScript thế hệ mới để tương tác với Ethereum/EVM, nhỏ gọn, tree-shakeable và kiểm tra kiểu tĩnh cực chặt cho ABI.
- **Ứng dụng trong dự án:** Dùng xuyên suốt `ssi-core`, `pinning-service`, `web-portal` và `e2e/`:
  - `createPublicClient` kèm `fallback([http(primary), http(fallback)])` trong [rpc.ts](../apps/web-portal/src/lib/rpc.ts) tăng độ sẵn sàng khi RPC chính nghẽn.
  - `publicClient.verifyMessage` trong [qr-presentation.ts](../packages/ssi-core/src/qr-presentation.ts) tự động xác minh cả EOA lẫn Smart Contract Wallet chuẩn **ERC-1271**.
  - `createWalletClient` & `decodeEventLog` trong [onchain-adapter.ts](../apps/pinning-service/src/onchain-adapter.ts).
- **Lý do chọn (so với `ethers.js` / `wagmi`):** Gói nhẹ hơn nhiều, TypeScript inference tự động từ `as const` ABI không cần chạy codegen (TypeChain), và cổng Verifier không cần cài ví Web3 nên dùng `viem` thuần gọn nhẹ hơn so với kéo thêm `wagmi`.

### 4.2. Fastify `v5` + `@fastify/cors` + `tsx`
- **Bản chất:** Web framework Node.js hiệu năng cao với overhead thấp và hỗ trợ TypeScript mượt mà; `tsx` giúp chạy trực tiếp file `.ts` không cần bước build trung gian khi phát triển.
- **Ứng dụng trong dự án:** [index.ts](../apps/pinning-service/src/index.ts), [directory.ts](../apps/pinning-service/src/directory.ts), [onchain-adapter.ts](../apps/pinning-service/src/onchain-adapter.ts). Giới hạn `bodyLimit = 5MB` chống spam quota Pinata, xác thực chữ ký ví trường (`x-issuer-signature` + replay window 5 phút), cung cấp API quản lý đa trường, cấp/thu hồi/cấp lại bằng và Social Recovery.
- **Lý do chọn (so với Express):** Nhanh hơn đáng kể, xử lý async/error tự nhiên, tích hợp sẵn pino logger cấu trúc JSON và kiểm soát `bodyLimit` chặt chẽ.

### 4.3. `Zod` (`v3.24+`)
- **Bản chất:** Thư viện khai báo và kiểm tra lược đồ dữ liệu (schema validation) cho TypeScript ở runtime.
- **Ứng dụng trong dự án:** [client.ts](../packages/config/src/client.ts) và [server.ts](../packages/config/src/server.ts) tách biệt tuyệt đối biến môi trường `NEXT_PUBLIC_*` (an toàn cho trình duyệt) với bí mật máy chủ (`PINATA_JWT`, `PINNING_SERVICE_PORT`).
- **Lý do chọn:** Phát hiện ngay lỗi cấu hình thiếu hoặc sai định dạng địa chỉ EVM (`0x[a-fA-F0-9]{40}`) / `chainId` (`31337` | `80002`) ngay lúc khởi động (fail-fast).

### 4.4. Lưu trữ Bền vững Cục bộ (`.local-data/` & Ghi nguyên tử)
- **Bản chất:** Ghi tệp theo kỹ thuật nguyên tử (`writeFileSync(path + ".tmp")` → `renameSync(tmp, path)`) kết hợp với Anvil `--state` giúp trạng thái cục bộ không bị hỏng file khi tắt đột ngột và không mất dữ liệu sau khi restart server.
- **Ứng dụng trong dự án:** [pin-store.ts](../apps/pinning-service/src/pin-store.ts) và [directory.ts](../apps/pinning-service/src/directory.ts) lưu tại `.local-data/` (được loại trừ trong [.gitignore](../.gitignore)).

---

## Phần 5: Giao diện Web Portal, Ví Trình duyệt & Xử lý QR (`apps/web-portal`)

### 5.1. Next.js `15` (App Router + Route Groups) & React `19`
- **Bản chất:** Framework React toàn diện hỗ trợ phân tách định tuyến bằng Route Groups `(issuer)`, `(holder)`, `(verifier)` mà không làm xấu đường dẫn URL.
- **Ứng dụng trong dự án:** Các page mỏng trong `apps/web-portal/src/app/` chỉ gọi các Feature Views (`IssuerView`, `HolderView`, `VerifierView`, `PdfGrantView`) và Custom Hooks (`useIssuerFlow`, `useHolderVault`, `useVerifierFlow`, `usePdfGrant`) để tách biệt hoàn toàn UI với nghiệp vụ.
- **Lý do chọn:** Hỗ trợ `transpilePackages` trong [next.config.ts](../apps/web-portal/next.config.ts) để import trực tiếp các package TypeScript nội bộ trong monorepo, đồng thời prerender trang tĩnh giúp tải giao diện nhanh.

### 5.2. Tailwind CSS `v3.4` + `cva` + `clsx` + `tailwind-merge` + `lucide-react`
- **Bản chất:** Hệ thống utility-first CSS kết hợp bộ tiện ích xây dựng UI component chuẩn Shadcn:
  - `class-variance-authority` (`cva`): định nghĩa các biến thể (`default`, `destructive`, `success`, `outline`...) cho `Button`, `Badge`, `Alert`.
  - `clsx` + `tailwind-merge` ([utils.ts](../apps/web-portal/src/lib/utils.ts)): gộp class Tailwind không bị xung đột ưu tiên.
  - `lucide-react`: bộ icon vector SVG sắc nét, tree-shakeable.
- **Ứng dụng trong dự án:** Toàn bộ bộ component trong `apps/web-portal/src/components/ui/` (bao gồm [select.tsx](../apps/web-portal/src/components/ui/select.tsx) — dropdown tùy chỉnh hỗ trợ bàn phím thay cho `<select>` thô của trình duyệt).

### 5.3. IndexedDB (`ed-blockchain-ssi-vault`)
- **Bản chất:** Cơ sở dữ liệu hướng đối tượng bất đồng bộ tích hợp sẵn trong trình duyệt, lưu trữ bền vững dung lượng lớn theo từng origin.
- **Ứng dụng trong dự án:** [vault.ts](../apps/web-portal/src/lib/vault.ts) lưu trữ bản mã của VC và khóa AES PDF, hỗ trợ xuất/nhập bản sao lưu `.vault.json` trong **1 giao dịch IndexedDB nguyên tử**.
- **Lý do chọn (so với `localStorage`):** `localStorage` chỉ giới hạn ~5MB, chạy đồng bộ gây nghẽn UI và dễ bị tràn khi lưu nhiều bằng cấp; IndexedDB không giới hạn chặt như vậy và hỗ trợ transaction nguyên tử.

### 5.4. Xử lý Mã QR: `qrcode` (Tạo ảnh) & `jsqr` + `BarcodeDetector` (Giải mã)
- **Bản chất:**
  - **`qrcode` (`v1.5`):** Sinh ảnh mã QR PNG ngay trên trình duyệt bằng tỷ lệ điểm ảnh nguyên (`scale: 8`, `margin: 4`, `errorCorrectionLevel: "L"`, `#000000/#ffffff` → `584×584 PNG`), tránh hoàn toàn lỗi méo ô vuông do làm tròn tỷ lệ lẻ trên QR mật độ cao (Version 12–15).
  - **`BarcodeDetector` + `jsqr` (`v1.4`):** Trên `/verifier` ([useVerifierFlow.ts](../apps/web-portal/src/hooks/useVerifierFlow.ts)), ưu tiên engine giải mã QR gốc C++ của trình duyệt Chrome/Edge (`BarcodeDetector`), sau đó fallback sang thư viện thuần JS `jsQR` đa tỷ lệ (`1×`, `2×`, `0.5×`) có đệm viền trắng *quiet zone* — hoạt động trên mọi trình duyệt mà không cần gửi ảnh lên server.

---

## Phần 6: Kiến trúc Monorepo, Chất lượng Mã & Kiểm thử / CI

### 6.1. `pnpm` Workspaces (`pnpm@9.15.0` qua `corepack`)
- **Bản chất:** Trình quản lý gói tiết kiệm ổ đĩa bằng content-addressable store, hỗ trợ giao thức `workspace:*` liên kết nội bộ 8 dự án trong cùng 1 kho mã nguồn ([pnpm-workspace.yaml](../pnpm-workspace.yaml)).
- **Quy tắc kiến trúc:** Áp đặt đồ thị phụ thuộc **một chiều**: `shared-types → config → contracts → storage-crypto & ssi-core → apps/*` để ngăn tuyệt đối vòng lặp phụ thuộc (circular dependency).

### 6.2. TypeScript `5.7+` Strict & ESLint `v9` (Flat Config)
- **Bản chất:** Kiểm tra kiểu tĩnh toàn bộ 7 workspace packages ([tsconfig.base.json](../tsconfig.base.json)) với `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, và quy tắc `@typescript-eslint/consistent-type-imports` trong [eslint.config.mjs](../eslint.config.mjs).
- **Lý do chọn:** Chặn lỗi `undefined` khi truy cập mảng/object ngay từ lúc biên dịch và ngăn lỗi import runtime vào các package chỉ chứa type như `shared-types`.

### 6.3. Node.js Native Test Runner (`node --test`) & Script E2E / Benchmark
- **Bản chất:** Bộ chạy test tích hợp sẵn trong Node.js (`>= 20`, không cần cài thêm Jest/Vitest).
- **Ứng dụng trong dự án:** Chạy tổng cộng **27 bài test JS/TS** (`storage-crypto` 4 + `ssi-core` 5 + `pinning-service` 12 + `STRIDE PoC` 6), kết hợp **18 bài test Foundry** = **45 bài test tự động**, cùng các script thực nghiệm [measure-latency.mjs](../e2e/measure-latency.mjs), [seed-local-demo.mjs](../e2e/seed-local-demo.mjs) và [verify-recovery-e2e.mjs](../e2e/verify-recovery-e2e.mjs).

### 6.4. GitHub Actions CI ([.github/workflows/ci.yml](../.github/workflows/ci.yml))
- **Bản chất:** Pipeline tích hợp liên tục chạy tự động trên mỗi `push` / `pull_request` với 2 job song song:
  1. `lint-and-typecheck`: `pnpm install --frozen-lockfile`, `lint`, `typecheck`, toàn bộ unit tests, `test:security` (STRIDE) và `bench:latency`.
  2. `contracts-test`: Cài Foundry toolchain, tải 3 thư viện Solidity đúng phiên bản cố định (`forge-std v1.9.6`, `ERC721A v4.3.0`, `OpenZeppelin v5.1.0`), chạy `forge test -vvv` và `GasBenchmark.t.sol`.

---

## Phần 7: Bảng So sánh Lựa chọn Công nghệ (Ôn tập Bảo vệ Q&A)

| Hạng mục | Công nghệ đã chọn | Phương án thay thế | Lý do chọn trong ED-Blockchain | Trade-off / Lưu ý |
| :--- | :--- | :--- | :--- | :--- |
| **Lưu trữ tổng thể** | Blockchain + IPFS + IndexedDB | PostgreSQL / MongoDB tập trung | Loại bỏ SPOF và nguy cơ sửa bằng cấp trong DB tập trung | Đòi hỏi đồng bộ trạng thái on-chain/off-chain (giải quyết bằng `vcHash`) |
| **Chuẩn NFT bằng cấp** | `ERC721A` + `ERC-5192` Soulbound | `ERC-721` thuần / `ERC-1155` | Khóa chuyển nhượng chuẩn hóa; giảm 8.14–10.38% gas khi cấp nhiều chứng chỉ cho cùng 1 SV | Tiết kiệm rất nhỏ (0.11–0.26%) khi mint cho nhiều ví khác nhau |
| **Khôi phục ví mất khóa** | `reissue()` nguyên tử + **ERC-4337 Social Recovery** | Chỉ dùng ví EOA / burn token cũ | Bảo toàn lịch sử kiểm toán (`isRevoked`); Smart Account giữ nguyên `tokenId` qua 2/3 Guardians + `ERC-1271` | Smart Account tốn gas deploy 1 lần (~1.2M gas); cần Bundler/Paymaster cho gasless UX |
| **Phương thức DID** | `did:ethr` (ERC-1056) | `did:key`, `did:web` | Gắn tự nhiên với EVM, hỗ trợ xoay delegate key; chặn `did:key` ở runtime chống silent downgrade | Cần truy vấn RPC `EthereumDIDRegistry` |
| **Payload mã QR** | Compact QR (`~374B`, Phương án B) | Nhúng toàn bộ JWT-VC (~2 KB) hoặc lưu VP trên server | Quét cực nhạy (mật độ thấp) và không tập trung hóa VP lên server | Verifier cần tải JWT-VC từ IPFS qua `vcCid` (đã tối ưu 1-RPC `getVerificationSnapshot`) |
| **Bảo mật tệp PDF gốc** | Web Crypto `AES-256-GCM` + `#k=...` + Access Grant 24h | Mã hóa phía server / Lưu công khai IPFS | Zero-Knowledge Server: máy chủ không bao giờ nắm khóa AES; AuthTag 128-bit phát hiện sửa 1 byte | Giới hạn *analog hole* nếu người xem lưu bản sao cục bộ trước khi hết 24h |
| **Foundry vs Hardhat** | **Foundry (`forge`, `anvil`)** | Hardhat | Biên dịch/test cực nhanh (Rust), tích hợp sẵn Fuzzing & Gas Benchmark | Cần cài binary Foundry (đã khắc phục bằng hỗ trợ cài cục bộ `.foundry/bin/`) |
| **Thư viện Web3** | **`viem`** | `ethers.js`, `web3.js` | Nhẹ, typed ABI tự động, tích hợp sẵn ERC-1271 (`publicClient.verifyMessage`) và Fallback RPC | Cú pháp hàm rời (functional) khác phong cách OOP của `ethers.js` |
| **Backend Proxy** | **Fastify v5 + Zod** | Express.js, NestJS | Nhẹ, nhanh, kiểm soát `bodyLimit` 5MB và validate env tách biệt client/server | Không phù hợp tác vụ ORM nặng (nhưng dự án không dùng SQL DB) |
| **Giải mã ảnh QR** | **`BarcodeDetector` + `jsQR` đa tỷ lệ** | Chỉ dùng camera WebRTC | Cho phép nhà tuyển dụng trên máy tính bàn tải trực tiếp ảnh `.png`/`.jpg` không cần webcam, chạy 100% cục bộ | Yêu cầu ảnh QR sinh đúng tỷ lệ nguyên (`scale: 8`, `margin: 4`) |
