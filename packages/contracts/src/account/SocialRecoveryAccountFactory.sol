// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {SocialRecoveryAccount} from "./SocialRecoveryAccount.sol";

/// @title SocialRecoveryAccountFactory
/// @notice Deterministic CREATE2 factory for deploying student ERC-4337 Social Recovery Smart Accounts.
contract SocialRecoveryAccountFactory {
    event AccountCreated(
        address indexed account,
        address indexed initialOwner,
        uint256 threshold,
        uint256 recoveryDelay,
        bytes32 salt
    );

    function createAccount(
        address initialOwner,
        address entryPoint,
        address[] calldata guardians,
        uint256 threshold,
        uint256 recoveryDelay,
        bytes32 salt
    ) external returns (SocialRecoveryAccount account) {
        address predicted = getAddress(initialOwner, entryPoint, guardians, threshold, recoveryDelay, salt);
        if (predicted.code.length > 0) {
            return SocialRecoveryAccount(payable(predicted));
        }

        account = new SocialRecoveryAccount{salt: salt}(
            initialOwner,
            entryPoint,
            guardians,
            threshold,
            recoveryDelay
        );
        emit AccountCreated(address(account), initialOwner, threshold, recoveryDelay, salt);
    }

    function getAddress(
        address initialOwner,
        address entryPoint,
        address[] calldata guardians,
        uint256 threshold,
        uint256 recoveryDelay,
        bytes32 salt
    ) public view returns (address) {
        bytes memory initCode = abi.encodePacked(
            type(SocialRecoveryAccount).creationCode,
            abi.encode(initialOwner, entryPoint, guardians, threshold, recoveryDelay)
        );
        bytes32 hash = keccak256(
            abi.encodePacked(bytes1(0xff), address(this), salt, keccak256(initCode))
        );
        return address(uint160(uint256(hash)));
    }
}
