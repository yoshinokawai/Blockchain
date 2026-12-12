# ADR-001: ERC721A kết hợp Soulbound (ERC-5192) và Cơ chế Thu hồi không Burn

- **Trạng thái:** Đã duyệt (Accepted)
- **Ngày:** 2026-12-13
- **Phụ trách:** TV1 (Smart Contracts & Benchmark)

## 1. Bối cảnh (Context)
Bằng cấp đại học cần được biểu diễn on-chain để chứng minh quyền sở hữu và trạng thái hiệu lực. Trường đại học thường phát hành bằng theo đợt tốt nghiệp (hàng trăm đến hàng nghìn sinh viên), do đó cần đánh giá chi phí gas batch minting. Đồng thời, bằng cấp gắn liền với danh tính cá nhân nên không được phép mua bán hay chuyển nhượng, và cần khả năng thu hồi minh bạch khi phát hiện gian lận hoặc cấp nhầm.

## 2. Quyết định (Decision)
1. **Kế thừa `ERC721A`** làm chuẩn NFT nền tảng cho `AcademicCredential.sol`.
2. **Khóa chuyển nhượng theo chuẩn ERC-5192 (Minimal Soulbound NFTs):**
   - Override `_beforeTokenTransfers(address from, address to, uint256 startTokenId, uint256 quantity)` để revert mọi giao dịch có `from != address(0)` (chỉ cho phép mint, chặn cả transfer lẫn burn).
   - Vô hiệu hóa `approve` và `setApprovalForAll` để tránh nhầm lẫn với các marketplace NFT.
   - Implement `locked(uint256 tokenId)`: kiểm tra `_exists(tokenId)` (revert nếu token chưa tồn tại), trả về `true` sau khi mint và phát sự kiện `Locked(tokenId)`.
3. **Thu hồi (Revocation) bằng cờ trạng thái thay vì `burn`:**
   - Cung cấp hàm `revoke(uint256 tokenId, bytes32 reasonHash)` giới hạn bởi `REVOKER_ROLE`.
   - Lưu `RevocationRecord { bool isRevoked; uint64 revokedAt; bytes32 reasonHash; }` trên chuỗi.
   - **Không gọi `_burn`** để bảo toàn lịch sử cấp phát phục vụ kiểm toán (audit trail) và tránh overhead cập nhật cấu trúc ownership của `ERC721A`.
4. **Neo hash VC on-chain:** Lưu `vcHashOf[tokenId] = keccak256(canonicalVC)` để ràng buộc mật mã giữa lớp W3C VC off-chain và trạng thái on-chain.

## 3. Hệ quả & Đánh đổi (Consequences & Trade-offs)
- **Ưu điểm:**
  - Bảo đảm tuyệt đối bằng cấp không thể bị bán/chuyển sang ví khác.
  - Verifier truy vấn trạng thái thu hồi tức thì qua 1 RPC call (`revocations(tokenId)`).
  - Bảo toàn dấu vết lịch sử nếu cần kiểm toán việc thu hồi hoặc cấp lại.
- **Giới hạn thực tế cần kiểm chứng (Đóng góp học thuật #1):**
  - `ERC721A` tối ưu gas mạnh nhất khi mint nhiều token cho **cùng 1 địa chỉ** (Kịch bản A). Khi mint hàng loạt cho **nhiều địa chỉ sinh viên khác nhau** (Kịch bản B), mỗi lần đổi `recipient` vẫn phải ghi 1 storage slot ownership mới.
  - Do đó, nhóm sẽ benchmark đối chứng công bằng giữa `ERC721A` và OpenZeppelin `ERC721` trên cả 2 kịch bản A & B (`N = 1, 5, 10, 50, 100`) để đưa ra kết luận khách quan trong báo cáo.
