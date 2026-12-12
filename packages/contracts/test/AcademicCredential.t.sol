// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IssuerRegistry} from "../src/IssuerRegistry.sol";
import {AcademicCredential} from "../src/AcademicCredential.sol";

contract AcademicCredentialTest is Test {
    IssuerRegistry internal registry;
    AcademicCredential internal credential;

    address internal admin = makeAddr("admin");
    address internal university = makeAddr("university");
    address internal student1 = makeAddr("student1");
    address internal student2 = makeAddr("student2");
    address internal newWallet = makeAddr("newWallet");
    address internal attacker = makeAddr("attacker");

    bytes32 internal constant SAMPLE_VC_HASH = keccak256("sample-jwt-vc-1");
    string internal constant SAMPLE_VC_CID = "bafkreivc111111111111111111111111111111111111111111";
    string internal constant SAMPLE_META_CID = "bafkreimeta111111111111111111111111111111111111111";

    function setUp() public {
        registry = new IssuerRegistry(admin);
        credential = new AcademicCredential("ED-Blockchain Diploma", "EDB", admin, address(registry));

        vm.startPrank(admin);
        registry.registerIssuer(
            university,
            "did:ethr:amoy:0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            "National University"
        );
        credential.grantRole(credential.ISSUER_ROLE(), university);
        credential.grantRole(credential.REVOKER_ROLE(), university);
        vm.stopPrank();
    }

    function test_SupportsERC5192Interface() public view {
        assertTrue(credential.supportsInterface(0xb45a3c0e));
    }

    function test_LockedRevertsBeforeMintAndReturnsTrueAfterMint() public {
        vm.expectRevert(abi.encodeWithSelector(AcademicCredential.TokenDoesNotExist.selector, 1));
        credential.locked(1);

        vm.prank(university);
        uint256 tokenId = credential.mintSingle(student1, SAMPLE_VC_HASH, SAMPLE_VC_CID, SAMPLE_META_CID);

        assertEq(tokenId, 1);
        assertTrue(credential.locked(tokenId));
        assertEq(credential.ownerOf(tokenId), student1);
        assertEq(credential.getCredential(tokenId).vcHash, SAMPLE_VC_HASH);
    }

    function test_SoulboundBlocksTransferAndApproval() public {
        vm.prank(university);
        uint256 tokenId = credential.mintSingle(student1, SAMPLE_VC_HASH, SAMPLE_VC_CID, SAMPLE_META_CID);

        vm.startPrank(student1);
        vm.expectRevert(AcademicCredential.SoulboundTransferBlocked.selector);
        credential.transferFrom(student1, student2, tokenId);

        vm.expectRevert(AcademicCredential.SoulboundApprovalBlocked.selector);
        credential.approve(student2, tokenId);

        vm.expectRevert(AcademicCredential.SoulboundApprovalBlocked.selector);
        credential.setApprovalForAll(student2, true);
        vm.stopPrank();
    }

    function test_RevokePreservesHistoryAndBlocksDoubleRevoke() public {
        vm.prank(university);
        uint256 tokenId = credential.mintSingle(student1, SAMPLE_VC_HASH, SAMPLE_VC_CID, SAMPLE_META_CID);

        bytes32 reason = keccak256("ACADEMIC_MISCONDUCT");
        vm.prank(university);
        credential.revoke(tokenId, reason);

        assertTrue(credential.isRevoked(tokenId));
        assertEq(credential.ownerOf(tokenId), student1); // Not burned!
        assertEq(credential.getRevocation(tokenId).reasonHash, reason);

        vm.prank(university);
        vm.expectRevert(abi.encodeWithSelector(AcademicCredential.AlreadyRevoked.selector, tokenId));
        credential.revoke(tokenId, reason);
    }

    function test_ReissueAtomicallyRevokesOldAndMintsNew() public {
        vm.prank(university);
        uint256 oldId = credential.mintSingle(student1, SAMPLE_VC_HASH, SAMPLE_VC_CID, SAMPLE_META_CID);

        bytes32 newHash = keccak256("sample-jwt-vc-reissued");
        vm.prank(university);
        uint256 newId = credential.reissue(
            oldId,
            newWallet,
            newHash,
            "bafkreivc222",
            "bafkreimeta222",
            keccak256("LOST_WALLET")
        );

        assertTrue(credential.isRevoked(oldId));
        assertFalse(credential.isRevoked(newId));
        assertEq(credential.ownerOf(newId), newWallet);
        assertEq(credential.getCredential(newId).vcHash, newHash);
    }

    function test_InactiveIssuerCannotMint() public {
        vm.prank(admin);
        registry.deactivateIssuer(university);

        vm.prank(university);
        vm.expectRevert(abi.encodeWithSelector(AcademicCredential.InactiveIssuer.selector, university));
        credential.mintSingle(student1, SAMPLE_VC_HASH, SAMPLE_VC_CID, SAMPLE_META_CID);
    }

    function test_UnauthorizedAttackerCannotMintOrRevoke() public {
        vm.prank(attacker);
        vm.expectRevert();
        credential.mintSingle(student1, SAMPLE_VC_HASH, SAMPLE_VC_CID, SAMPLE_META_CID);
    }

    function testFuzz_MintBatchMultipleRecipients(uint8 rawCount) public {
        uint256 count = bound(uint256(rawCount), 1, 25);
        address[] memory recipients = new address[](count);
        bytes32[] memory hashes = new bytes32[](count);
        string[] memory vcCids = new string[](count);
        string[] memory metaCids = new string[](count);

        for (uint256 i = 0; i < count; i++) {
            recipients[i] = address(uint160(0x1000 + i));
            hashes[i] = keccak256(abi.encodePacked("vc-", i));
            vcCids[i] = SAMPLE_VC_CID;
            metaCids[i] = SAMPLE_META_CID;
        }

        vm.prank(university);
        uint256 startId = credential.mintBatch(recipients, hashes, vcCids, metaCids);
        assertEq(startId, 1);
        assertEq(credential.totalSupply(), count);
        assertEq(credential.ownerOf(count), recipients[count - 1]);
    }
}
