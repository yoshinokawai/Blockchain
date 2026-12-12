# Sequence Diagrams — 3 Luồng nghiệp vụ cốt lõi của ED-Blockchain

---

## 1. Luồng Phát hành Bằng cấp (Issuance — Đơn lẻ & Batch)

```mermaid
sequenceDiagram
    autonumber
    actor Issuer as Trường ĐH (Issuer UI)
    participant Crypto as storage-crypto (Client)
    participant Pin as pinning-service
    participant IPFS as IPFS / Pinata
    participant SSI as ssi-core (did:ethr)
    participant Chain as AcademicCredential (Polygon Amoy)

    Issuer->>Crypto: Nhập metadata + tệp PDF gốc
    Crypto->>Crypto: Sinh khóa AES-256 ngẫu nhiên + IV (12B)<br/>Mã hóa PDF bằng AES-256-GCM
    Issuer->>Pin: Gửi Encrypted PDF + Public Metadata<br/>(kèm chữ ký ví Issuer)
    Pin->>Chain: Kiểm tra IssuerRegistry.isActiveIssuer(issuer)
    Chain-->>Pin: active = true
    Pin->>IPFS: Pin Encrypted PDF & Public Metadata
    IPFS-->>Pin: Trả về encryptedPdfCid & publicMetadataCid
    Pin-->>Issuer: Trả về 2 CIDs
    Issuer->>SSI: Tạo & ký JWT-VC (chứa CIDs, issuerDID, holderDID, tokenId)
    SSI-->>Issuer: Trả về signedJwtVC & vcHash = keccak256(VC)
    Issuer->>Chain: Gọi mintSingle / mintBatch(recipients, vcHashes, metadataCids)
    Chain-->>Issuer: Phát sự kiện Locked(tokenId) (ERC-5192)
    Note over Issuer: Chuyển giao signedJwtVC + khóa AES<br/>cho Sinh viên lưu vào IndexedDB Vault
```

---

## 2. Luồng Chia sẻ & Xác minh nhanh (< 5 giây) + Access Grant 24h

```mermaid
sequenceDiagram
    autonumber
    actor Holder as Sinh viên (Holder Vault)
    actor Verifier as Nhà tuyển dụng (Verifier UI - Không cần ví)
    participant SSI as ssi-core (Client)
    participant Chain as Polygon Amoy RPC
    participant IPFS as IPFS Gateway
    participant Pin as pinning-service

    Holder->>SSI: Ký Verifiable Presentation (VP = JWT-VC + tokenId + chainId)
    Holder-->>Verifier: Chia sẻ QR Code / Verify Link
    Note over Verifier: Bắt đầu đo thời gian xác minh (mục tiêu < 5s)
    Verifier->>SSI: Bước 1: Resolve issuerDID (EthereumDIDRegistry)<br/>& kiểm tra IssuerRegistry.isActiveIssuer()
    SSI->>Chain: eth_call (DID + IssuerRegistry)
    Chain-->>SSI: Issuer active = true
    Verifier->>SSI: Bước 2: Xác minh chữ ký Issuer (VC) & Holder (VP)
    Verifier->>Chain: Bước 3 & 4: Đọc vcHashOf(tokenId) & revocations(tokenId)
    Chain-->>Verifier: vcHash khớp & isRevoked = false
    Verifier->>IPFS: Tải Public Metadata (plaintext)
    IPFS-->>Verifier: Hiển thị kết quả HỢP LỆ + thông tin bằng cấp (< 5s)

    rect rgb(240, 248, 255)
        Note over Holder,Pin: Tùy chọn: Xem tệp PDF gốc (Access Grant 24h)
        Holder->>Pin: Ký & gửi AccessGrant (tokenId, cid, expiresAt <= 24h)
        Pin->>Chain: Xác nhận ownerOf(tokenId) == holderAddress
        Pin-->>Holder: Trả về grantId
        Holder-->>Verifier: Gửi link /verify/pdf/{grantId}#k={aesKeyBase64Url}
        Verifier->>Pin: GET /grants/{grantId}/file (KHÔNG gửi #k lên server)
        Pin-->>Verifier: Stream ciphertext PDF (nếu now < expiresAt)
        Verifier->>Verifier: Giải mã AES-256-GCM cục bộ bằng #k và hiển thị PDF
    end
```

---

## 3. Luồng Thu hồi (Revocation) & Cấp lại khi Mất ví (Re-issuance)

```mermaid
sequenceDiagram
    autonumber
    actor Student as Sinh viên (Mất ví cũ)
    actor University as Trường ĐH (REVOKER + ISSUER)
    participant Chain as AcademicCredential (Polygon Amoy)
    actor Verifier as Nhà tuyển dụng

    Note over Student,University: Kịch bản A: Thu hồi do gian lận / cấp nhầm
    University->>Chain: revoke(oldTokenId, reasonHash)
    Chain->>Chain: Đặt revocations[oldTokenId].isRevoked = true<br/>(KHÔNG burn — giữ lịch sử kiểm toán)
    Verifier->>Chain: Kiểm tra VP cũ (chứa oldTokenId)
    Chain-->>Verifier: isRevoked == true -> Kết luận ĐÃ BỊ THU HỒI

    Note over Student,University: Kịch bản B: Mất ví -> Cấp lại (Re-issuance)
    Student->>University: Xác minh danh tính ngoài chuỗi & cung cấp ví mới
    University->>University: Ký JWT-VC mới cho holderDID mới
    University->>Chain: reissue(oldTokenId, newWallet, newVcHash, newCid)
    Chain->>Chain: Nguyên tử (Atomic):<br/>1. Revoke oldTokenId<br/>2. Mint newTokenId (Soulbound) cho newWallet
    Chain-->>University: Hoàn tất reissue (oldTokenId vô hiệu, newTokenId hợp lệ)
```
