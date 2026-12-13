# Cấu trúc Slide Bảo vệ (14 Slides — 15 phút)

> **Phân bổ thời lượng chuẩn 60/40:**
> - **40% (6 phút):** Bài toán, Kiến trúc 4 lớp & Demo Trực tiếp End-to-End (Slide 1–5, Slide 11)
> - **60% (9 phút):** 3 Đóng góp Học thuật Định lượng, Phân tích Giới hạn & Kết luận (Slide 6–10, Slide 12–14)

| Slide | Tiêu đề | Người nói | Thời lượng | Nội dung trọng tâm |
| :---: | :--- | :---: | :---: | :--- |
| **1** | Trang bìa & Thông tin nhóm | TV1 | 0:30 | Tên đề tài, nhóm 3 thành viên, mục tiêu `< 5s` xác minh & 3 đóng góp định lượng |
| **2** | Đặt vấn đề & Hạn chế hiện tại | TV1 | 1:00 | Xác minh thủ công mất ngày/tuần, giả mạo bằng cấp, sinh viên không thực sự sở hữu chứng chỉ |
| **3** | Kiến trúc Tổng thể 4 Lớp | TV1 | 1:00 | Sơ đồ 4 lớp (Web Portal/SSI Vault · `did:ethr`/W3C VC · Hybrid IPFS/AES-256-GCM · ERC721A Soulbound) |
| **4** | Thiết kế Smart Contract & 4 Quyết định Kiến trúc | TV1 | 1:00 | Tóm tắt `ADR-001` → `ADR-004` (ERC-5192, không burn, Zero-Knowledge Server, Compact QR ~400B) |
| **5** | Quy trình Xác minh 4 Bước & Mô hình Chia sẻ Hybrid | TV2 | 1:00 | Sequence Diagram xác minh 4 bước không cần ví + Access Grant 24h (`#k=...`) |
| **6** | **Đóng góp #1:** Thiết kế Benchmark Gas `ERC-721` vs `ERC721A` | TV1 | 1:00 | 8 cấu hình (`N = 1, 10, 50, 100` × Kịch bản A cùng ví & Kịch bản B nhiều ví) |
| **7** | **Đóng góp #1:** Kết quả Thực đo & Phân tích `_packedOwnerships` | TV1 | 1:30 | Biểu đồ so sánh gas; chỉ ra trung thực biên lợi ích thực tế ở Kịch bản B |
| **8** | **Đóng góp #2:** Phân tích Bề mặt Tấn công STRIDE | TV2 | 1:30 | Ma trận 6 nhóm STRIDE + kết quả **6/6 PoC tấn công tự động** đều bị chặn |
| **9** | **Đóng góp #3:** Ma trận Tuân thủ Chuẩn W3C VC & DID Core | TV2 | 1:30 | Đạt **11/12 tiêu chí `MUST` (91.7%)**, lý giải lựa chọn Compact QR (~400B) & On-chain Revocation |
| **10** | Đo đạc Độ trễ Xác minh (`30 lượt`, mục tiêu `< 5s`) | TV3 | 1:00 | Cold vs Warm cache, `p50`, `p95`, `max` (Local baseline `p95 = 8.69ms` + Polygon Amoy) |
| **11** | **Demo Trực tiếp End-to-End** *(theo `DEMO_SCRIPT.md`)* | Cả nhóm | 4:30 | Issue trên Amoy → Holder Vault & QR → Verifier ẩn danh `< 5s` → PDF `#k=` → Revoke |
| **12** | Giới hạn Hiện tại (Trung thực Khoa học) | TV3 | 0:30 | Analog Hole, RFC 6979 EOA, điểm tập trung `reissue` |
| **13** | Hướng Phát triển Tương lai | TV2 | 0:30 | ERC-4337 Account Abstraction + Social Recovery; ZKP Selective Disclosure (BBS+) |
| **14** | Kết luận & Q&A | TV1 | — | Tóm tắt 3 đóng góp + Mời hội đồng đặt câu hỏi |
