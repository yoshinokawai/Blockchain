// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IIssuerRegistry} from "./interfaces/IIssuerRegistry.sol";

/// @title IssuerRegistry
/// @notice On-chain registry of authorized academic institutions (Issuers) mapped 1:1 with `did:ethr`.
contract IssuerRegistry is AccessControl, IIssuerRegistry {
    mapping(address => IssuerInfo) private _issuers;
    mapping(bytes32 => address) private _didHashToAddress;

    error ZeroAddress();
    error EmptyDid();
    error EmptyInstitutionName();
    error IssuerAlreadyRegistered(address issuer);
    error DidAlreadyRegistered(string did);
    error IssuerNotFound(address issuer);
    error IssuerAlreadyInactive(address issuer);
    error IssuerAlreadyActive(address issuer);

    event IssuerRegistered(address indexed issuer, string did, string institutionName, uint64 registeredAt);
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
}
