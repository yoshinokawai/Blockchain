// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {IssuerRegistry} from "../src/IssuerRegistry.sol";
import {AcademicCredential} from "../src/AcademicCredential.sol";
import {
    PackedUserOperation,
    SocialRecoveryAccount
} from "../src/account/SocialRecoveryAccount.sol";
import {SocialRecoveryAccountFactory} from "../src/account/SocialRecoveryAccountFactory.sol";

contract SocialRecoveryAccountTest is Test {
    IssuerRegistry internal registry;
    AcademicCredential internal credential;
    SocialRecoveryAccountFactory internal factory;

    address internal admin = makeAddr("admin");
    address internal university = makeAddr("university");
    address internal entryPoint = makeAddr("entryPoint");

    uint256 internal oldOwnerPk = 0xA11CE;
    uint256 internal newOwnerPk = 0xB0B01;
    uint256 internal attackerPk = 0xBAD01;

    address internal oldOwner;
    address internal newOwner;
    address internal attacker;

    address internal guardian1 = makeAddr("guardian1");
    address internal guardian2 = makeAddr("guardian2");
    address internal guardian3 = makeAddr("guardian3");

    function setUp() public {
        oldOwner = vm.addr(oldOwnerPk);
        newOwner = vm.addr(newOwnerPk);
        attacker = vm.addr(attackerPk);

        registry = new IssuerRegistry(admin);
        credential = new AcademicCredential("ED-Blockchain", "EDB", admin, address(registry));
        factory = new SocialRecoveryAccountFactory();

        vm.startPrank(admin);
        registry.registerIssuerWithCode(
            university,
            "did:ethr:anvil:0x1111111111111111111111111111111111111111",
            "HUST",
            "bk24"
        );
        credential.grantRole(credential.ISSUER_ROLE(), university);
        credential.grantRole(credential.REVOKER_ROLE(), university);
        vm.stopPrank();
    }

    function _deployStudentAccount(uint256 delaySeconds) internal returns (SocialRecoveryAccount) {
        address[] memory guardians = new address[](3);
        guardians[0] = guardian1;
        guardians[1] = guardian2;
        guardians[2] = guardian3;

        bytes32 salt = keccak256("student-1000");
        address predicted = factory.getAddress(oldOwner, entryPoint, guardians, 2, delaySeconds, salt);
        SocialRecoveryAccount acc = factory.createAccount(
            oldOwner,
            entryPoint,
            guardians,
            2,
            delaySeconds,
            salt
        );
        assertEq(address(acc), predicted);
        return acc;
    }

    function _signHash(uint256 pk, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function test_SocialRecoveryKeepsSoulboundNftAndRotatesErc1271Key() public {
        uint256 delay24h = 24 hours;
        SocialRecoveryAccount account = _deployStudentAccount(delay24h);

        // Mint Soulbound NFT directly to the Smart Account
        vm.prank(university);
        uint256 tokenId = credential.mintSingle(
            address(account),
            keccak256("vc-smart-account"),
            "bafkvc1",
            "bafkmeta1"
        );
        assertEq(credential.ownerOf(tokenId), address(account));
        assertTrue(credential.locked(tokenId));

        // Before recovery: ERC-1271 accepts oldOwner signature and rejects newOwner/attacker
        bytes32 qrDigest = MessageHashUtils.toEthSignedMessageHash(bytes("ED-Blockchain Compact Presentation v1"));
        bytes memory oldSig = _signHash(oldOwnerPk, qrDigest);
        bytes memory newSig = _signHash(newOwnerPk, qrDigest);

        assertEq(account.isValidSignature(qrDigest, oldSig), bytes4(0x1626ba7e));
        assertEq(account.isValidSignature(qrDigest, newSig), bytes4(0xffffffff));

        // Step 1: Guardian 1 initiates recovery to newOwner
        vm.prank(guardian1);
        uint256 recId = account.initiateRecovery(newOwner);

        // Cannot execute with only 1/2 approvals
        vm.expectRevert(abi.encodeWithSelector(SocialRecoveryAccount.InsufficientApprovals.selector, 1, 2));
        account.executeRecovery(recId);

        // Step 2: Guardian 2 approves (reaches 2/3 threshold -> starts 24h timelock)
        vm.prank(guardian2);
        account.approveRecovery(recId);

        // Cannot execute before timelock elapses
        vm.expectRevert();
        account.executeRecovery(recId);

        // Step 3: Fast-forward 24h and execute recovery
        vm.warp(block.timestamp + delay24h);
        account.executeRecovery(recId);

        // Owner rotated on the EXACT SAME Smart Account address!
        assertEq(account.owner(), newOwner);
        // Soulbound NFT stays untouched on the SAME address & SAME tokenId (no revoke/reissue needed!)
        assertEq(credential.ownerOf(tokenId), address(account));
        assertFalse(credential.isRevoked(tokenId));

        // Old lost key is immediately invalid via ERC-1271; new key is valid!
        assertEq(account.isValidSignature(qrDigest, oldSig), bytes4(0xffffffff));
        assertEq(account.isValidSignature(qrDigest, newSig), bytes4(0x1626ba7e));
    }

    function test_OwnerCanCancelMaliciousRecoveryBeforeTimelock() public {
        SocialRecoveryAccount account = _deployStudentAccount(24 hours);

        vm.prank(guardian1);
        uint256 recId = account.initiateRecovery(attacker);
        vm.prank(guardian2);
        account.approveRecovery(recId);

        // Real owner notices suspicious recovery and cancels it before timelock
        vm.prank(oldOwner);
        account.cancelRecovery(recId);

        vm.warp(block.timestamp + 25 hours);
        vm.expectRevert(abi.encodeWithSelector(SocialRecoveryAccount.RecoveryNotActive.selector, recId));
        account.executeRecovery(recId);
        assertEq(account.owner(), oldOwner);
    }

    function test_Erc4337ValidateUserOp() public {
        SocialRecoveryAccount account = _deployStudentAccount(0);

        bytes32 userOpHash = keccak256("erc4337-user-op-1");
        bytes32 ethSigned = MessageHashUtils.toEthSignedMessageHash(userOpHash);

        PackedUserOperation memory validOp;
        validOp.sender = address(account);
        validOp.signature = _signHash(oldOwnerPk, ethSigned);

        // Non-entryPoint caller reverts
        vm.expectRevert(SocialRecoveryAccount.OnlyEntryPoint.selector);
        account.validateUserOp(validOp, userOpHash, 0);

        // EntryPoint validates genuine owner signature -> 0
        vm.prank(entryPoint);
        assertEq(account.validateUserOp(validOp, userOpHash, 0), 0);

        // EntryPoint rejects forged attacker signature -> 1 (SIG_VALIDATION_FAILED)
        PackedUserOperation memory forgedOp;
        forgedOp.sender = address(account);
        forgedOp.signature = _signHash(attackerPk, ethSigned);

        vm.prank(entryPoint);
        assertEq(account.validateUserOp(forgedOp, userOpHash, 0), 1);
    }
}
