// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721A} from "erc721a/contracts/ERC721A.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IERC5192} from "./interfaces/IERC5192.sol";
import {IIssuerRegistry} from "./interfaces/IIssuerRegistry.sol";

/// @title AcademicCredential
/// @notice Soulbound (ERC-5192) Academic Credential NFT built on ERC721A with
///         non-burning revocation, atomic re-issuance, and on-chain VC hash/CID anchoring.
contract AcademicCredential is ERC721A, AccessControl, IERC5192 {
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");
    bytes32 public constant REVOKER_ROLE = keccak256("REVOKER_ROLE");

    /// @dev ERC-5192 interface ID = 0xb45a3c0e
    bytes4 private constant _INTERFACE_ID_ERC5192 = 0xb45a3c0e;
    uint256 public constant MAX_BATCH_SIZE = 100;

    struct CredentialOnChainData {
        bytes32 vcHash;
        string vcCid;
        string metadataCid;
        address issuer;
        uint64 issuedAt;
    }

    struct RevocationRecord {
        bool isRevoked;
        uint64 revokedAt;
        bytes32 reasonHash;
    }

    IIssuerRegistry public immutable issuerRegistry;

    mapping(uint256 => CredentialOnChainData) private _credentials;
    mapping(uint256 => RevocationRecord) private _revocations;

    error ZeroAddress();
    error InactiveIssuer(address issuer);
    error SoulboundTransferBlocked();
    error SoulboundApprovalBlocked();
    error ArrayLengthMismatch();
    error EmptyBatch();
    error BatchTooLarge(uint256 size, uint256 maxSize);
    error InvalidVcHash();
    error EmptyCid();
    error TokenDoesNotExist(uint256 tokenId);
    error AlreadyRevoked(uint256 tokenId);
    error UnauthorizedRevoker(address caller, uint256 tokenId);

    event CredentialIssued(
        uint256 indexed tokenId,
        address indexed recipient,
        address indexed issuer,
        bytes32 vcHash,
        string vcCid,
        string metadataCid
    );

    event CredentialRevoked(
        uint256 indexed tokenId,
        address indexed revoker,
        uint64 revokedAt,
        bytes32 reasonHash
    );

    event CredentialReissued(
        uint256 indexed oldTokenId,
        uint256 indexed newTokenId,
        address indexed newRecipient,
        bytes32 newVcHash
    );

    modifier onlyActiveIssuer() {
        if (!issuerRegistry.isActiveIssuer(msg.sender)) revert InactiveIssuer(msg.sender);
        _;
    }

    constructor(
        string memory name_,
        string memory symbol_,
        address admin,
        address issuerRegistryAddress
    ) ERC721A(name_, symbol_) {
        if (admin == address(0) || issuerRegistryAddress == address(0)) revert ZeroAddress();
        issuerRegistry = IIssuerRegistry(issuerRegistryAddress);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ISSUER_ROLE, admin);
        _grantRole(REVOKER_ROLE, admin);
    }

    /// @notice Start token IDs at 1 so tokenId == 0 is never a valid credential.
    function _startTokenId() internal pure override returns (uint256) {
        return 1;
    }

    /// @notice Issue a single Soulbound academic credential.
    function mintSingle(
        address recipient,
        bytes32 vcHash,
        string calldata vcCid,
        string calldata metadataCid
    ) external onlyRole(ISSUER_ROLE) onlyActiveIssuer returns (uint256 tokenId) {
        tokenId = _issueSingle(recipient, vcHash, vcCid, metadataCid, uint64(block.timestamp));
    }

    /// @notice Batch mint credentials to multiple distinct student wallets (Benchmark Scenario B).
    function mintBatch(
        address[] calldata recipients,
        bytes32[] calldata vcHashes,
        string[] calldata vcCids,
        string[] calldata metadataCids
    ) external onlyRole(ISSUER_ROLE) onlyActiveIssuer returns (uint256 startTokenId) {
        uint256 len = recipients.length;
        if (len == 0) revert EmptyBatch();
        if (len > MAX_BATCH_SIZE) revert BatchTooLarge(len, MAX_BATCH_SIZE);
        if (len != vcHashes.length || len != vcCids.length || len != metadataCids.length) {
            revert ArrayLengthMismatch();
        }

        startTokenId = _nextTokenId();
        uint64 nowTs = uint64(block.timestamp);
        for (uint256 i = 0; i < len; ) {
            _issueSingle(recipients[i], vcHashes[i], vcCids[i], metadataCids[i], nowTs);
            unchecked {
                ++i;
            }
        }
    }

    /// @notice Batch mint multiple credentials to the SAME student wallet in one ERC721A _mint call
    ///         (e.g., diploma + transcript + language certificate — Benchmark Scenario A).
    function mintBatchSameRecipient(
        address recipient,
        bytes32[] calldata vcHashes,
        string[] calldata vcCids,
        string[] calldata metadataCids
    ) external onlyRole(ISSUER_ROLE) onlyActiveIssuer returns (uint256 startTokenId) {
        uint256 len = vcHashes.length;
        if (len == 0) revert EmptyBatch();
        if (len > MAX_BATCH_SIZE) revert BatchTooLarge(len, MAX_BATCH_SIZE);
        if (recipient == address(0)) revert ZeroAddress();
        if (len != vcCids.length || len != metadataCids.length) {
            revert ArrayLengthMismatch();
        }

        startTokenId = _nextTokenId();
        _mint(recipient, len);

        uint64 nowTs = uint64(block.timestamp);
        for (uint256 i = 0; i < len; ) {
            if (vcHashes[i] == bytes32(0)) revert InvalidVcHash();
            if (bytes(vcCids[i]).length == 0 || bytes(metadataCids[i]).length == 0) revert EmptyCid();

            uint256 tokenId = startTokenId + i;
            _credentials[tokenId] = CredentialOnChainData({
                vcHash: vcHashes[i],
                vcCid: vcCids[i],
                metadataCid: metadataCids[i],
                issuer: msg.sender,
                issuedAt: nowTs
            });

            emit Locked(tokenId);
            emit CredentialIssued(tokenId, recipient, msg.sender, vcHashes[i], vcCids[i], metadataCids[i]);
            unchecked {
                ++i;
            }
        }
    }

    /// @notice Revoke a credential without burning it to preserve on-chain audit trail.
    function revoke(
        uint256 tokenId,
        bytes32 reasonHash
    ) external onlyRole(REVOKER_ROLE) {
        _revokeInternal(tokenId, reasonHash);
    }

    /// @notice Atomically revoke an old credential (lost wallet) and issue a new one to `newRecipient`.
    function reissue(
        uint256 oldTokenId,
        address newRecipient,
        bytes32 newVcHash,
        string calldata newVcCid,
        string calldata newMetadataCid,
        bytes32 reasonHash
    ) external onlyRole(ISSUER_ROLE) onlyRole(REVOKER_ROLE) onlyActiveIssuer returns (uint256 newTokenId) {
        _revokeInternal(oldTokenId, reasonHash);
        newTokenId = _issueSingle(newRecipient, newVcHash, newVcCid, newMetadataCid, uint64(block.timestamp));
        emit CredentialReissued(oldTokenId, newTokenId, newRecipient, newVcHash);
    }

    // =========================================================================
    // View Functions (Used by Verifier 4-step check)
    // =========================================================================

    function getCredential(uint256 tokenId) external view returns (CredentialOnChainData memory) {
        if (!_exists(tokenId)) revert TokenDoesNotExist(tokenId);
        return _credentials[tokenId];
    }

    function getRevocation(uint256 tokenId) external view returns (RevocationRecord memory) {
        if (!_exists(tokenId)) revert TokenDoesNotExist(tokenId);
        return _revocations[tokenId];
    }

    /// @notice Single-RPC verification snapshot combining owner, credential data,
    ///         issuer active status, and revocation record to minimize Amoy RPC latency.
    function getVerificationSnapshot(
        uint256 tokenId
    )
        external
        view
        returns (
            address owner,
            CredentialOnChainData memory credential,
            bool issuerActive,
            RevocationRecord memory revocation
        )
    {
        if (!_exists(tokenId)) revert TokenDoesNotExist(tokenId);
        owner = ownerOf(tokenId);
        credential = _credentials[tokenId];
        issuerActive = issuerRegistry.isActiveIssuer(credential.issuer);
        revocation = _revocations[tokenId];
    }

    function isRevoked(uint256 tokenId) external view returns (bool) {
        if (!_exists(tokenId)) revert TokenDoesNotExist(tokenId);
        return _revocations[tokenId].isRevoked;
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        if (!_exists(tokenId)) revert TokenDoesNotExist(tokenId);
        return string.concat("ipfs://", _credentials[tokenId].metadataCid);
    }

    // =========================================================================
    // ERC-5192 Soulbound Enforcement
    // =========================================================================

    /// @inheritdoc IERC5192
    function locked(uint256 tokenId) external view override returns (bool) {
        if (!_exists(tokenId)) revert TokenDoesNotExist(tokenId);
        return true;
    }

    /// @dev Allow ONLY minting (`from == address(0)`). Block all transfers AND burns.
    function _beforeTokenTransfers(
        address from,
        address to,
        uint256 startTokenId,
        uint256 quantity
    ) internal virtual override {
        if (from != address(0)) revert SoulboundTransferBlocked();
        super._beforeTokenTransfers(from, to, startTokenId, quantity);
    }

    function approve(address, uint256) public payable override {
        revert SoulboundApprovalBlocked();
    }

    function setApprovalForAll(address, bool) public pure override {
        revert SoulboundApprovalBlocked();
    }

    function supportsInterface(
        bytes4 interfaceId
    ) public view virtual override(ERC721A, AccessControl) returns (bool) {
        return interfaceId == _INTERFACE_ID_ERC5192 || super.supportsInterface(interfaceId);
    }

    // =========================================================================
    // Internal Helpers
    // =========================================================================

    function _issueSingle(
        address recipient,
        bytes32 vcHash,
        string calldata vcCid,
        string calldata metadataCid,
        uint64 issuedAt
    ) internal returns (uint256 tokenId) {
        if (recipient == address(0)) revert ZeroAddress();
        if (vcHash == bytes32(0)) revert InvalidVcHash();
        if (bytes(vcCid).length == 0 || bytes(metadataCid).length == 0) revert EmptyCid();

        tokenId = _nextTokenId();
        _mint(recipient, 1);

        _credentials[tokenId] = CredentialOnChainData({
            vcHash: vcHash,
            vcCid: vcCid,
            metadataCid: metadataCid,
            issuer: msg.sender,
            issuedAt: issuedAt
        });

        emit Locked(tokenId);
        emit CredentialIssued(tokenId, recipient, msg.sender, vcHash, vcCid, metadataCid);
    }

    function _revokeInternal(uint256 tokenId, bytes32 reasonHash) internal {
        if (!_exists(tokenId)) revert TokenDoesNotExist(tokenId);
        if (
            msg.sender != _credentials[tokenId].issuer &&
            !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)
        ) {
            revert UnauthorizedRevoker(msg.sender, tokenId);
        }
        RevocationRecord storage rec = _revocations[tokenId];
        if (rec.isRevoked) revert AlreadyRevoked(tokenId);

        rec.isRevoked = true;
        rec.revokedAt = uint64(block.timestamp);
        rec.reasonHash = reasonHash;

        emit CredentialRevoked(tokenId, msg.sender, rec.revokedAt, reasonHash);
    }
}
