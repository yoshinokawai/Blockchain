// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IIssuerRegistry} from "./interfaces/IIssuerRegistry.sol";

/// @title IssuerRegistry
/// @notice On-chain registry of authorized academic institutions (Issuers) mapped 1:1 with `did:ethr`.
contract IssuerRegistry is AccessControl, IIssuerRegistry {
    mapping(address => IssuerInfo) private _issuers;
    mapping(bytes32 => address) private _didHashToAddress;
    mapping(address => string) private _signatureCodes;
    mapping(bytes32 => address) private _sigCodeHashToAddress;

    error ZeroAddress();
    error EmptyDid();
    error EmptyInstitutionName();
    error IssuerAlreadyRegistered(address issuer);
    error DidAlreadyRegistered(string did);
    error IssuerNotFound(address issuer);
    error IssuerAlreadyInactive(address issuer);
    error IssuerAlreadyActive(address issuer);
    error InvalidSignatureCode(string code);
    error SignatureCodeAlreadyRegistered(string code);

    event IssuerRegistered(address indexed issuer, string did, string institutionName, uint64 registeredAt);
    event IssuerSignatureCodeAssigned(address indexed issuer, string signatureCode);
    event IssuerDeactivated(address indexed issuer, uint64 deactivatedAt);
    event IssuerReactivated(address indexed issuer, uint64 reactivatedAt);

    constructor(address admin) {
        if (admin == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    function registerIssuer(
        address issuer,
        string calldata did,
        string calldata institutionName
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _registerIssuerInternal(issuer, did, institutionName);
    }

    /// @notice Register an authorized academic institution with a unique anti-forgery signature code
    ///         (4-16 ASCII alphanumeric chars, containing at least 2 letters and 2 digits, e.g. "a1b1", "bk24").
    function registerIssuerWithCode(
        address issuer,
        string calldata did,
        string calldata institutionName,
        string calldata signatureCode
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        string memory normalized = _normalizeAndValidateCode(signatureCode);
        bytes32 codeHash = keccak256(bytes(normalized));
        if (_sigCodeHashToAddress[codeHash] != address(0)) {
            revert SignatureCodeAlreadyRegistered(normalized);
        }

        _registerIssuerInternal(issuer, did, institutionName);

        _signatureCodes[issuer] = normalized;
        _sigCodeHashToAddress[codeHash] = issuer;

        emit IssuerSignatureCodeAssigned(issuer, normalized);
    }

    function _registerIssuerInternal(
        address issuer,
        string calldata did,
        string calldata institutionName
    ) internal {
        if (issuer == address(0)) revert ZeroAddress();
        if (bytes(did).length == 0) revert EmptyDid();
        if (bytes(institutionName).length == 0) revert EmptyInstitutionName();
        if (_issuers[issuer].registeredAt != 0) revert IssuerAlreadyRegistered(issuer);

        bytes32 didHash = keccak256(bytes(did));
        if (_didHashToAddress[didHash] != address(0)) revert DidAlreadyRegistered(did);

        uint64 nowTs = uint64(block.timestamp);
        _issuers[issuer] = IssuerInfo({
            issuerAddress: issuer,
            did: did,
            institutionName: institutionName,
            isActive: true,
            registeredAt: nowTs,
            deactivatedAt: 0
        });
        _didHashToAddress[didHash] = issuer;

        emit IssuerRegistered(issuer, did, institutionName, nowTs);
    }

    function _normalizeAndValidateCode(string calldata raw) internal pure returns (string memory) {
        bytes memory src = bytes(raw);
        uint256 len = src.length;
        if (len < 4 || len > 16) revert InvalidSignatureCode(raw);

        bytes memory out = new bytes(len);
        uint256 letters = 0;
        uint256 digits = 0;

        for (uint256 i = 0; i < len; ) {
            bytes1 c = src[i];
            if (c >= 0x30 && c <= 0x39) {
                // '0'..'9'
                out[i] = c;
                unchecked {
                    ++digits;
                }
            } else if (c >= 0x61 && c <= 0x7A) {
                // 'a'..'z'
                out[i] = c;
                unchecked {
                    ++letters;
                }
            } else if (c >= 0x41 && c <= 0x5A) {
                // 'A'..'Z' -> lowercase
                out[i] = bytes1(uint8(c) + 32);
                unchecked {
                    ++letters;
                }
            } else {
                revert InvalidSignatureCode(raw);
            }
            unchecked {
                ++i;
            }
        }

        if (letters < 2 || digits < 2) revert InvalidSignatureCode(raw);
        return string(out);
    }

    function _toLowerAscii(string calldata raw) internal pure returns (string memory) {
        bytes memory src = bytes(raw);
        bytes memory out = new bytes(src.length);
        for (uint256 i = 0; i < src.length; ) {
            bytes1 c = src[i];
            if (c >= 0x41 && c <= 0x5A) {
                out[i] = bytes1(uint8(c) + 32);
            } else {
                out[i] = c;
            }
            unchecked {
                ++i;
            }
        }
        return string(out);
    }

    function deactivateIssuer(address issuer) external onlyRole(DEFAULT_ADMIN_ROLE) {
        IssuerInfo storage info = _issuers[issuer];
        if (info.registeredAt == 0) revert IssuerNotFound(issuer);
        if (!info.isActive) revert IssuerAlreadyInactive(issuer);

        info.isActive = false;
        info.deactivatedAt = uint64(block.timestamp);

        emit IssuerDeactivated(issuer, info.deactivatedAt);
    }

    function reactivateIssuer(address issuer) external onlyRole(DEFAULT_ADMIN_ROLE) {
        IssuerInfo storage info = _issuers[issuer];
        if (info.registeredAt == 0) revert IssuerNotFound(issuer);
        if (info.isActive) revert IssuerAlreadyActive(issuer);

        info.isActive = true;
        info.deactivatedAt = 0;

        emit IssuerReactivated(issuer, uint64(block.timestamp));
    }

    function isActiveIssuer(address issuer) external view override returns (bool) {
        return _issuers[issuer].isActive;
    }

    function getIssuer(address issuer) external view override returns (IssuerInfo memory) {
        if (_issuers[issuer].registeredAt == 0) revert IssuerNotFound(issuer);
        return _issuers[issuer];
    }

    function getIssuerAddressByDid(string calldata did) external view override returns (address) {
        return _didHashToAddress[keccak256(bytes(did))];
    }

    function getIssuerSignatureCode(address issuer) external view override returns (string memory) {
        if (_issuers[issuer].registeredAt == 0) revert IssuerNotFound(issuer);
        return _signatureCodes[issuer];
    }

    function getIssuerAddressBySignatureCode(string calldata signatureCode) external view override returns (address) {
        string memory normalized = _toLowerAscii(signatureCode);
        return _sigCodeHashToAddress[keccak256(bytes(normalized))];
    }
}
