// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {IERC1271} from "@openzeppelin/contracts/interfaces/IERC1271.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";

/// @notice Minimal ERC-4337 v0.7 PackedUserOperation struct for IAccount.validateUserOp compatibility.
struct PackedUserOperation {
    address sender;
    uint256 nonce;
    bytes initCode;
    bytes callData;
    bytes32 accountGasLimits;
    uint256 preVerificationGas;
    bytes32 gasFees;
    bytes paymasterAndData;
    bytes signature;
}

/// @title SocialRecoveryAccount
/// @notice Minimal ERC-4337 compatible Smart Account with ERC-1271 signature validation
///         and M-of-N Guardian Social Recovery + timelock. Allows a student to recover
///         wallet control after losing their owner key WITHOUT changing the Smart Account
///         address and WITHOUT revoking or re-issuing their Soulbound AcademicCredential NFT.
contract SocialRecoveryAccount is IERC1271, IERC721Receiver {
    bytes4 internal constant _ERC1271_MAGIC_VALUE = 0x1626ba7e;
    uint256 internal constant _SIG_VALIDATION_SUCCESS = 0;
    uint256 internal constant _SIG_VALIDATION_FAILED = 1;

    struct RecoveryRequest {
        address proposedOwner;
        uint256 approvals;
        uint64 executeAfter;
        bool executed;
        bool canceled;
    }

    address public owner;
    address public immutable entryPoint;
    uint256 public immutable threshold;
    uint256 public immutable recoveryDelay;
    uint256 public recoveryNonce;

    address[] private _guardians;
    mapping(address => bool) public isGuardian;
    mapping(uint256 => RecoveryRequest) public recoveries;
    mapping(uint256 => mapping(address => bool)) public hasApproved;

    error ZeroAddress();
    error InvalidThreshold(uint256 threshold, uint256 guardianCount);
    error DuplicateOrInvalidGuardian(address guardian);
    error OnlyOwner();
    error OnlyEntryPoint();
    error OnlyGuardian();
    error RecoveryNotFound(uint256 recoveryId);
    error RecoveryNotActive(uint256 recoveryId);
    error AlreadyApproved(uint256 recoveryId, address guardian);
    error InsufficientApprovals(uint256 current, uint256 required);
    error TimelockNotElapsed(uint64 executeAfter, uint64 currentTime);
    error ExecutionFailed();

    event RecoveryInitiated(
        uint256 indexed recoveryId,
        address indexed initiator,
        address indexed proposedOwner
    );
    event RecoveryApproved(
        uint256 indexed recoveryId,
        address indexed guardian,
        uint256 totalApprovals,
        uint64 executeAfter
    );
    event OwnershipRecovered(
        uint256 indexed recoveryId,
        address indexed oldOwner,
        address indexed newOwner
    );
    event RecoveryCanceled(uint256 indexed recoveryId, address indexed canceledBy);

    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }

    modifier onlyEntryPoint() {
        if (msg.sender != entryPoint) revert OnlyEntryPoint();
        _;
    }

    modifier onlyGuardian() {
        if (!isGuardian[msg.sender]) revert OnlyGuardian();
        _;
    }

    constructor(
        address initialOwner,
        address entryPointAddress,
        address[] memory initialGuardians,
        uint256 recoveryThreshold,
        uint256 delaySeconds
    ) {
        if (initialOwner == address(0) || entryPointAddress == address(0)) revert ZeroAddress();
        uint256 count = initialGuardians.length;
        if (recoveryThreshold == 0 || recoveryThreshold > count) {
            revert InvalidThreshold(recoveryThreshold, count);
        }

        owner = initialOwner;
        entryPoint = entryPointAddress;
        threshold = recoveryThreshold;
        recoveryDelay = delaySeconds;

        for (uint256 i = 0; i < count; ) {
            address g = initialGuardians[i];
            if (g == address(0) || g == initialOwner || isGuardian[g]) {
                revert DuplicateOrInvalidGuardian(g);
            }
            isGuardian[g] = true;
            _guardians.push(g);
            unchecked {
                ++i;
            }
        }
    }

    receive() external payable {}

    // =========================================================================
    // ERC-4337 IAccount Core
    // =========================================================================

    function validateUserOp(
        PackedUserOperation calldata userOp,
        bytes32 userOpHash,
        uint256 missingAccountFunds
    ) external onlyEntryPoint returns (uint256 validationData) {
        bytes32 ethSignedHash = MessageHashUtils.toEthSignedMessageHash(userOpHash);
        (address recovered, ECDSA.RecoverError err, ) = ECDSA.tryRecover(ethSignedHash, userOp.signature);

        if (missingAccountFunds > 0) {
            (bool paid, ) = payable(msg.sender).call{value: missingAccountFunds}("");
            // Ignore return value per ERC-4337 EntryPoint specification
            paid;
        }

        if (err != ECDSA.RecoverError.NoError || recovered != owner) {
            return _SIG_VALIDATION_FAILED;
        }
        return _SIG_VALIDATION_SUCCESS;
    }

    function execute(
        address target,
        uint256 value,
        bytes calldata data
    ) external returns (bytes memory result) {
        if (msg.sender != owner && msg.sender != entryPoint) revert OnlyOwner();
        (bool ok, bytes memory ret) = target.call{value: value}(data);
        if (!ok) revert ExecutionFailed();
        return ret;
    }

    // =========================================================================
    // ERC-1271 Smart Contract Signature Verification (Used by Verifier Step 2)
    // =========================================================================

    /// @inheritdoc IERC1271
    function isValidSignature(
        bytes32 hash,
        bytes memory signature
    ) external view override returns (bytes4 magicValue) {
        (address recovered, ECDSA.RecoverError err, ) = ECDSA.tryRecover(hash, signature);
        if (err == ECDSA.RecoverError.NoError && recovered == owner) {
            return _ERC1271_MAGIC_VALUE;
        }
        return 0xffffffff;
    }

    // =========================================================================
    // M-of-N Guardian Social Recovery
    // =========================================================================

    function initiateRecovery(address newOwner) external onlyGuardian returns (uint256 recoveryId) {
        if (newOwner == address(0) || newOwner == owner) revert ZeroAddress();

        recoveryId = ++recoveryNonce;
        RecoveryRequest storage req = recoveries[recoveryId];
        req.proposedOwner = newOwner;
        req.approvals = 1;
        hasApproved[recoveryId][msg.sender] = true;

        if (threshold == 1) {
            req.executeAfter = uint64(block.timestamp + recoveryDelay);
        }

        emit RecoveryInitiated(recoveryId, msg.sender, newOwner);
        emit RecoveryApproved(recoveryId, msg.sender, 1, req.executeAfter);
    }

    function approveRecovery(uint256 recoveryId) external onlyGuardian {
        RecoveryRequest storage req = recoveries[recoveryId];
        if (req.proposedOwner == address(0)) revert RecoveryNotFound(recoveryId);
        if (req.executed || req.canceled) revert RecoveryNotActive(recoveryId);
        if (hasApproved[recoveryId][msg.sender]) revert AlreadyApproved(recoveryId, msg.sender);

        hasApproved[recoveryId][msg.sender] = true;
        req.approvals += 1;

        if (req.approvals >= threshold && req.executeAfter == 0) {
            req.executeAfter = uint64(block.timestamp + recoveryDelay);
        }

        emit RecoveryApproved(recoveryId, msg.sender, req.approvals, req.executeAfter);
    }

    function executeRecovery(uint256 recoveryId) external {
        RecoveryRequest storage req = recoveries[recoveryId];
        if (req.proposedOwner == address(0)) revert RecoveryNotFound(recoveryId);
        if (req.executed || req.canceled) revert RecoveryNotActive(recoveryId);
        if (req.approvals < threshold) {
            revert InsufficientApprovals(req.approvals, threshold);
        }
        if (uint64(block.timestamp) < req.executeAfter) {
            revert TimelockNotElapsed(req.executeAfter, uint64(block.timestamp));
        }

        req.executed = true;
        address oldOwner = owner;
        owner = req.proposedOwner;

        emit OwnershipRecovered(recoveryId, oldOwner, req.proposedOwner);
    }

    function cancelRecovery(uint256 recoveryId) external onlyOwner {
        RecoveryRequest storage req = recoveries[recoveryId];
        if (req.proposedOwner == address(0)) revert RecoveryNotFound(recoveryId);
        if (req.executed || req.canceled) revert RecoveryNotActive(recoveryId);

        req.canceled = true;
        emit RecoveryCanceled(recoveryId, msg.sender);
    }

    function getGuardians() external view returns (address[] memory) {
        return _guardians;
    }

    // =========================================================================
    // ERC-721 Receiver
    // =========================================================================

    function onERC721Received(
        address,
        address,
        uint256,
        bytes calldata
    ) external pure override returns (bytes4) {
        return IERC721Receiver.onERC721Received.selector;
    }
}
