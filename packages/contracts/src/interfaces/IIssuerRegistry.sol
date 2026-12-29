// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IIssuerRegistry {
    struct IssuerInfo {
        address issuerAddress;
        string did;
        string institutionName;
        bool isActive;
        uint64 registeredAt;
        uint64 deactivatedAt;
    }

    function isActiveIssuer(address issuer) external view returns (bool);
    function getIssuer(address issuer) external view returns (IssuerInfo memory);
    function getIssuerAddressByDid(string calldata did) external view returns (address);
    function getIssuerSignatureCode(address issuer) external view returns (string memory);
    function getIssuerAddressBySignatureCode(string calldata signatureCode) external view returns (address);
}
