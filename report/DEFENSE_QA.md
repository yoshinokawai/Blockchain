# Bộ 10 Câu hỏi Phản biện Hội đồng & Gợi ý Trả lời (DEFENSE_QA.md)

> **Mục tiêu:** Giúp cả 3 thành viên trả lời đồng nhất, sắc bén, trung thực khoa học và dẫn chứng thẳng vào **ADRs**, **mã nguồn** và **số liệu benchmark**.

---

### Câu 1: *Tại sao dùng `ERC721A` nếu cấp bằng cho nhiều sinh viên (nhiều địa chỉ ví khác nhau) thì mức tiết kiệm gas không đạt 60–80% như quảng cáo?*
- **Trả lời (TV1):** Chính xác ạ — đây cũng là **Đóng góp học thuật #1** của nhóm. `ERC721A` chỉ đạt mức tiết kiệm tối đa khi mint nhiều chứng chỉ cho **cùng 1 sinh viên** (*Kịch bản A*: bằng tốt nghiệp + bảng điểm + chứng chỉ ngoại ngữ). Khi mint cho **nhiều ví khác nhau** (*Kịch bản B*), mỗi địa chỉ vẫn phải ghi 1 storage slot ownership mới và chi phí lớn nhất lúc này thuộc về struct `CredentialOnChainData` (`vcHash`, `vcCid`, `metadataCid`). Nhóm đã viết contract đối chứng `AcademicCredentialERC721.sol` và benchmark 8 cấu hình trên cả 2 kịch bản để chứng minh trung thực biên lợi ích thực tế thay vì chỉ trích dẫn lý thuyết.

### Câu 2: *Làm sao ngăn sinh viên bán hoặc chuyển nhượng bằng đại học NFT sang ví người khác?*
- **Trả lời (TV1):** `AcademicCredential.sol` tuân thủ chuẩn **ERC-5192 (Minimal Soulbound NFTs)**: override `_beforeTokenTransfers` chặn mọi giao dịch có `from != address(0)` (chặn cả transfer lẫn burn), đồng thời vô hiệu hóa `approve` và `setApprovalForAll`. Hàm `locked(tokenId)` kiểm tra `_exists(tokenId)` và trả về `true` sau khi mint (`ADR-001`, đã có unit test trong `AcademicCredential.t.sol`).

### Câu 3: *Khi thu hồi bằng cấp (`revoke`), tại sao không `burn` luôn NFT cho gọn?*
- **Trả lời (TV1):** Nếu `burn`, lịch sử cấp phát và lý do thu hồi sẽ mất dấu trên state hiện tại, đồng thời `burn` trên `ERC721A` tạo thêm overhead cập nhật cấu trúc `_packedOwnerships`. Nhóm chọn lưu `RevocationRecord { isRevoked, revokedAt, reasonHash }` để giữ nguyên dấu vết kiểm toán (audit trail) và giúp Verifier truy vấn tức thì trong 1 RPC call.

### Câu 4: *Nếu `pinning-service` cấp quyền xem PDF trong 24 giờ, vậy server đó có đọc lén được bảng điểm/PDF của sinh viên không?*
- **Trả lời (TV2):** **Không thể.** `pinning-service` được thiết kế theo nguyên tắc **Zero-Knowledge Server** (`ADR-002`): nó chỉ lưu và phân phối ciphertext AES-256-GCM trong thời hạn 24 giờ sau khi kiểm tra chữ ký `AccessGrant` của sinh viên. Khóa giải mã AES-256 chỉ được truyền qua **URL fragment (`#k=...`)** — theo chuẩn HTTP/trình duyệt, phần sau dấu `#` không bao giờ gửi lên server, và quá trình giải mã diễn ra 100% tại trình duyệt nhà tuyển dụng.

### Câu 5: *Sau khi hết 24 giờ, nếu nhà tuyển dụng đã lưu sẵn file ciphertext và link `#k=...` về máy thì họ vẫn xem lại được — có phải là lỗ hổng không?*
- **Trả lời (TV2):** Nhóm đã phân tích minh bạch hiện tượng này là **Analog Hole** trong báo cáo STRIDE (`docs/benchmarks/attack-surface-analysis.md`). Cũng giống như việc nhà tuyển dụng chụp màn hình hoặc in bản PDF đã xem, đây là giới hạn cố hữu của phân phối nội dung số. Access Grant 24h giải quyết bài toán kiểm soát truy cập ở tầng phân phối (ngăn link bị chia sẻ lại về sau truy cập được vào server/IPFS proxy), chứ không thay thế DRM phần cứng.

### Câu 6: *Tại sao ở `ADR-003` lại nói `did:ethr` hỗ trợ key rotation nhưng khi sinh viên mất ví vẫn phải nhờ Trường gọi `reissue()`?*
- **Trả lời (TV2):** Trong chuẩn ERC-1056 (`EthereumDIDRegistry`), lệnh `changeOwner` hoặc `addDelegate` **bắt buộc phải ký bằng root key hiện tại**. Do đó:
  - `did:ethr` key rotation được dùng cho **Trường đại học (Issuer)** xoay khóa nhân viên phòng đào tạo (`delegate key`) định kỳ mà không đổi DID của Trường.
  - Còn khi **sinh viên mất hoàn toàn root private key**, không thể tự xoay khóa được nên phải xác minh danh tính ngoài chuỗi với Trường để gọi hàm `reissue()` nguyên tử (vừa `revoke` token cũ vừa `mint` token mới). Đây là điểm tập trung duy nhất và nhóm đề xuất hướng mở rộng bằng **ERC-4337 Account Abstraction + Social Recovery**.

### Câu 7: *Một W3C Verifiable Presentation đầy đủ nặng 2–4 KB, làm sao nhét vừa mã QR để điện thoại quét được?*
- **Trả lời (TV2 & TV3):** Đây là lý do nhóm chốt **Compact QR Phương án B** (`ADR-003`): mã QR chỉ chứa `CompactQrPresentation` (~350–500 bytes, gồm `tokenId`, `chainId`, `contractAddress`, `holderDid`, `nonce`, `holderSignature`) — đã kiểm chứng bằng unit test `< 600 bytes`, quét cực nhạy từ 20–30 cm. Verifier đọc `vcCid` neo trên Smart Contract để tải đầy đủ `JWT-VC` từ IPFS và xác minh đủ 4 bước mà không cần lưu VP trên server tập trung.

### Câu 8: *Tại sao không bật auto-fallback sang `did:key` khi `did:ethr` bị lỗi RPC?*
- **Trả lời (TV2):** Tự động hạ cấp ngầm từ `did:ethr` sang `did:key` ở runtime là một **lỗ hổng silent downgrade** — Verifier sẽ không biết danh tính Issuer đã chuyển sang phương thức không có on-chain registry. Vì vậy `parseEthrDid` từ chối tuyệt đối `did:key` ở runtime (kiểm chứng bằng `STRIDE-E` PoC), và `did:key` chỉ được dùng trong unit test.

### Câu 9: *Ví SSI trên trình duyệt (IndexedDB) dẫn xuất khóa từ chữ ký EIP-712 có rủi ro gì nếu sinh viên dùng ví phần cứng hoặc xóa trình duyệt?*
- **Trả lời (TV3):** Nhóm khai báo rõ 2 điểm này trong `ADR-004`:
  1. Dẫn xuất khóa qua `EIP-712 + HKDF-SHA256` yêu cầu ví EOA sinh chữ ký ECDSA tất định theo chuẩn **RFC 6979** (MetaMask EOA mặc định hỗ trợ).
  2. Để chống mất dữ liệu khi xóa cache hoặc đổi máy, `SSIVault` cung cấp tính năng **Export/Import tệp sao lưu `.vault.json` đã mã hóa** (`exportEncryptedVaultBackup` / `importEncryptedVaultBackup`).

### Câu 10: *Dữ liệu Public Metadata lưu plaintext trên IPFS có vi phạm quyền riêng tư không?*
- **Trả lời (TV3):** Nhóm áp dụng mô hình **Hybrid Selective Disclosure**: Public Metadata trên IPFS chỉ chứa thông tin tối thiểu mà sinh viên đồng ý công khai trên CV (họ tên, tên bằng, chuyên ngành, năm tốt nghiệp, tên trường) — không chứa CCCD, điểm chi tiết, địa chỉ hay ngày sinh. Toàn bộ thông tin nhạy cảm nằm trong tệp PDF gốc đã mã hóa AES-256-GCM. Hướng mở rộng tiếp theo là **ZKP (BBS+)** để che giấu ở cấp từng trường dữ liệu.
