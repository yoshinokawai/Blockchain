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
}
