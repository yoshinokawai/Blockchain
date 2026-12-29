// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IssuerRegistry} from "../src/IssuerRegistry.sol";

contract IssuerRegistryTest is Test {
    IssuerRegistry internal registry;
    address internal admin = makeAddr("admin");
    address internal uniA = makeAddr("uniA");
    address internal stranger = makeAddr("stranger");

    string internal constant DID_A = "did:ethr:amoy:0x1111111111111111111111111111111111111111";

    function setUp() public {
        registry = new IssuerRegistry(admin);
    }

    function test_RegisterAndLookupIssuer() public {
        vm.prank(admin);
        registry.registerIssuer(uniA, DID_A, "University of Technology");

        assertTrue(registry.isActiveIssuer(uniA));
        assertEq(registry.getIssuerAddressByDid(DID_A), uniA);
        assertEq(registry.getIssuer(uniA).institutionName, "University of Technology");
    }

    function test_RevertWhenNonAdminRegisters() public {
        vm.prank(stranger);
        vm.expectRevert();
        registry.registerIssuer(uniA, DID_A, "Fake University");
    }

    function test_DeactivateAndReactivateIssuer() public {
        vm.startPrank(admin);
        registry.registerIssuer(uniA, DID_A, "University of Technology");
        registry.deactivateIssuer(uniA);
        assertFalse(registry.isActiveIssuer(uniA));

        registry.reactivateIssuer(uniA);
        assertTrue(registry.isActiveIssuer(uniA));
        vm.stopPrank();
    }

    function test_RevertDuplicateIssuerOrDid() public {
        vm.startPrank(admin);
        registry.registerIssuer(uniA, DID_A, "University of Technology");

        vm.expectRevert(abi.encodeWithSelector(IssuerRegistry.IssuerAlreadyRegistered.selector, uniA));
        registry.registerIssuer(uniA, "did:ethr:amoy:0x2222", "Duplicate");

        vm.expectRevert(abi.encodeWithSelector(IssuerRegistry.DidAlreadyRegistered.selector, DID_A));
        registry.registerIssuer(stranger, DID_A, "Duplicate DID");
        vm.stopPrank();
    }

    function test_RegisterIssuerWithSignatureCodeAndLookup() public {
        vm.prank(admin);
        registry.registerIssuerWithCode(uniA, DID_A, "HUST", "BK24");

        assertTrue(registry.isActiveIssuer(uniA));
        assertEq(registry.getIssuerSignatureCode(uniA), "bk24");
        assertEq(registry.getIssuerAddressBySignatureCode("BK24"), uniA);
        assertEq(registry.getIssuerAddressBySignatureCode("bk24"), uniA);
    }

    function test_RevertInvalidOrDuplicateSignatureCode() public {
        vm.startPrank(admin);

        // Missing digits
        vm.expectRevert(abi.encodeWithSelector(IssuerRegistry.InvalidSignatureCode.selector, "abcd"));
        registry.registerIssuerWithCode(uniA, DID_A, "HUST", "abcd");

        // Missing letters
        vm.expectRevert(abi.encodeWithSelector(IssuerRegistry.InvalidSignatureCode.selector, "1234"));
        registry.registerIssuerWithCode(uniA, DID_A, "HUST", "1234");

        // Too short (< 2 letters + 2 digits)
        vm.expectRevert(abi.encodeWithSelector(IssuerRegistry.InvalidSignatureCode.selector, "a1b"));
        registry.registerIssuerWithCode(uniA, DID_A, "HUST", "a1b");

        // Special character
        vm.expectRevert(abi.encodeWithSelector(IssuerRegistry.InvalidSignatureCode.selector, "ab-12"));
        registry.registerIssuerWithCode(uniA, DID_A, "HUST", "ab-12");

        // Valid registration
        registry.registerIssuerWithCode(uniA, DID_A, "HUST", "a1b1");

        // Duplicate code (case-insensitive)
        vm.expectRevert(abi.encodeWithSelector(IssuerRegistry.SignatureCodeAlreadyRegistered.selector, "a1b1"));
        registry.registerIssuerWithCode(
            stranger,
            "did:ethr:amoy:0x2222222222222222222222222222222222222222",
            "Fake Uni",
            "A1B1"
        );
        vm.stopPrank();
    }
}
