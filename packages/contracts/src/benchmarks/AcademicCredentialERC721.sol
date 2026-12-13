// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IERC5192} from "../interfaces/IERC5192.sol";
import {IIssuerRegistry} from "../interfaces/IIssuerRegistry.sol";

/// @title AcademicCredentialERC721 (Benchmark Baseline)
/// @notice Standard OpenZeppelin ERC-721 implementation with IDENTICAL Soulbound (ERC-5192),
///         IssuerRegistry, vcHash/CID anchoring, and revocation semantics to `AcademicCredential`
///         (ERC721A) for fair apples-to-apples gas benchmarking (Academic Contribution #1).
contract AcademicCredentialERC721 is ERC721, AccessControl, IERC5192 {
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");
    bytes32 public constant REVOKER_ROLE = keccak256("REVOKER_ROLE");
    bytes4 private constant _INTERFACE_ID_ERC5192 = 0xb45a3c0e;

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
    uint256 private _nextTokenId = 1;

    mapping(uint256 => CredentialOnChainData) private _credentials;
    mapping(uint256 => RevocationRecord) private _revocations;

    error ZeroAddress();
    error InactiveIssuer(address issuer);
    error SoulboundTransferBlocked();
    error SoulboundApprovalBlocked();
    error ArrayLengthMismatch();
    error EmptyBatch();
    error InvalidVcHash();
    error EmptyCid();
    error TokenDoesNotExist(uint256 tokenId);
    error AlreadyRevoked(uint256 tokenId);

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

    modifier onlyActiveIssuer() {
        if (!issuerRegistry.isActiveIssuer(msg.sender)) revert InactiveIssuer(msg.sender);
        _;
    }

    constructor(
        string memory name_,
        string memory symbol_,
        address admin,
        address issuerRegistryAddress
    ) ERC721(name_, symbol_) {
        if (admin == address(0) || issuerRegistryAddress == address(0)) revert ZeroAddress();
        issuerRegistry = IIssuerRegistry(issuerRegistryAddress);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ISSUER_ROLE, admin);
        _grantRole(REVOKER_ROLE, admin);
    }

    /// @notice Batch mint to N distinct student wallets (Benchmark Scenario B).
    function mintBatch(
        address[] calldata recipients,
        bytes32[] calldata vcHashes,
        string[] calldata vcCids,
        string[] calldata metadataCids
    ) external onlyRole(ISSUER_ROLE) onlyActiveIssuer returns (uint256 startTokenId) {
        uint256 len = recipients.length;
        if (len == 0) revert EmptyBatch();
        if (len != vcHashes.length || len != vcCids.length || len != metadataCids.length) {
            revert ArrayLengthMismatch();
        }

        startTokenId = _nextTokenId;
        uint64 nowTs = uint64(block.timestamp);
        for (uint256 i = 0; i < len; ) {
            _issueInternal(recipients[i], vcHashes[i], vcCids[i], metadataCids[i], nowTs);
            unchecked {
                ++i;
            }
        }
    }

    /// @notice Batch mint N credentials to the SAME student wallet (Benchmark Scenario A).
    function mintBatchSameRecipient(
        address recipient,
        bytes32[] calldata vcHashes,
        string[] calldata vcCids,
        string[] calldata metadataCids
    ) external onlyRole(ISSUER_ROLE) onlyActiveIssuer returns (uint256 startTokenId) {
        uint256 len = vcHashes.length;
        if (len == 0) revert EmptyBatch();
        if (recipient == address(0)) revert ZeroAddress();
        if (len != vcCids.length || len != metadataCids.length) {
            revert ArrayLengthMismatch();
        }

        startTokenId = _nextTokenId;
        uint64 nowTs = uint64(block.timestamp);
        for (uint256 i = 0; i < len; ) {
            _issueInternal(recipient, vcHashes[i], vcCids[i], metadataCids[i], nowTs);
            unchecked {
                ++i;
            }
        }
    }

    function revoke(uint256 tokenId, bytes32 reasonHash) external onlyRole(REVOKER_ROLE) {
        if (_ownerOf(tokenId) == address(0)) revert TokenDoesNotExist(tokenId);
        RevocationRecord storage rec = _revocations[tokenId];
        if (rec.isRevoked) revert AlreadyRevoked(tokenId);

        rec.isRevoked = true;
        rec.revokedAt = uint64(block.timestamp);
        rec.reasonHash = reasonHash;
        emit CredentialRevoked(tokenId, msg.sender, rec.revokedAt, reasonHash);
    }

    function locked(uint256 tokenId) external view override returns (bool) {
        if (_ownerOf(tokenId) == address(0)) revert TokenDoesNotExist(tokenId);
        return true;
    }

    function _update(address to, uint256 tokenId, address auth) internal virtual override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0)) revert SoulboundTransferBlocked();
        return super._update(to, tokenId, auth);
    }

    function approve(address, uint256) public pure override {
        revert SoulboundApprovalBlocked();
    }

    function setApprovalForAll(address, bool) public pure override {
        revert SoulboundApprovalBlocked();
    }

    function supportsInterface(
        bytes4 interfaceId
    ) public view virtual override(ERC721, AccessControl) returns (bool) {
        return interfaceId == _INTERFACE_ID_ERC5192 || super.supportsInterface(interfaceId);
    }

    function _issueInternal(
        address recipient,
        bytes32 vcHash,
        string calldata vcCid,
        string calldata metadataCid,
        uint64 nowTs
    ) internal {
        if (recipient == address(0)) revert ZeroAddress();
        if (vcHash == bytes32(0)) revert InvalidVcHash();
        if (bytes(vcCid).length == 0 || bytes(metadataCid).length == 0) revert EmptyCid();

        uint256 tokenId = _nextTokenId++;
        _mint(recipient, tokenId);

        _credentials[tokenId] = CredentialOnChainData({
            vcHash: vcHash,
            vcCid: vcCid,
            metadataCid: metadataCid,
            issuer: msg.sender,
            issuedAt: nowTs
        });

        emit Locked(tokenId);
        emit CredentialIssued(tokenId, recipient, msg.sender, vcHash, vcCid, metadataCid);
    }
}
