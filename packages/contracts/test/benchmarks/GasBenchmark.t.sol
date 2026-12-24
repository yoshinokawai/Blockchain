// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {IssuerRegistry} from "../../src/IssuerRegistry.sol";
import {AcademicCredential} from "../../src/AcademicCredential.sol";
import {AcademicCredentialERC721} from "../../src/benchmarks/AcademicCredentialERC721.sol";

/// @title GasBenchmarkTest (Academic Contribution #1)
/// @notice Benchmarks 8 configurations: N = {1, 10, 50, 100} across
///         Scenario A (same recipient) and Scenario B (distinct recipients)
///         comparing standard OpenZeppelin ERC-721 vs ERC721A Soulbound.
contract GasBenchmarkTest is Test {
    IssuerRegistry internal registry;
    AcademicCredential internal erc721a;
    AcademicCredentialERC721 internal erc721;

    address internal admin = makeAddr("admin");
    address internal university = makeAddr("university");
    address internal singleStudent = makeAddr("singleStudent");

    string internal constant VC_CID = "bafkreivc111111111111111111111111111111111111111111";
    string internal constant META_CID = "bafkreimeta111111111111111111111111111111111111111";

    function setUp() public {
        registry = new IssuerRegistry(admin);
        erc721a = new AcademicCredential("EDB-721A", "EDBA", admin, address(registry));
        erc721 = new AcademicCredentialERC721("EDB-721", "EDB", admin, address(registry));

        vm.startPrank(admin);
        registry.registerIssuer(
            university,
            "did:ethr:amoy:0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            "Benchmark University"
        );
        erc721a.grantRole(erc721a.ISSUER_ROLE(), university);
        erc721.grantRole(erc721.ISSUER_ROLE(), university);
        vm.stopPrank();
    }

    function test_BenchmarkAllConfigurations() public {
        uint256[5] memory batchSizes = [uint256(1), 5, 10, 50, 100];

        console2.log("scenario,batch_size,erc721_total_gas,erc721a_total_gas,gas_saved,pct_saved");

        // Scenario A: Same recipient (diploma + transcript + certificates)
        for (uint256 i = 0; i < batchSizes.length; i++) {
            uint256 n = batchSizes[i];
            (bytes32[] memory hashes, string[] memory vcCids, string[] memory metaCids) = _buildPayloads(n);

            vm.prank(university);
            uint256 g1 = gasleft();
            erc721.mintBatchSameRecipient(singleStudent, hashes, vcCids, metaCids);
            uint256 gas721 = g1 - gasleft();

            vm.prank(university);
            uint256 g2 = gasleft();
            erc721a.mintBatchSameRecipient(singleStudent, hashes, vcCids, metaCids);
            uint256 gas721a = g2 - gasleft();

            _logRow("A_same_recipient", n, gas721, gas721a);
        }

        // Scenario B: N distinct student wallets
        for (uint256 i = 0; i < batchSizes.length; i++) {
            uint256 n = batchSizes[i];
            address[] memory recipients = new address[](n);
            for (uint256 j = 0; j < n; j++) {
                recipients[j] = address(uint160(0x10000 + i * 1000 + j));
            }
            (bytes32[] memory hashes, string[] memory vcCids, string[] memory metaCids) = _buildPayloads(n);

            vm.prank(university);
            uint256 g1 = gasleft();
            erc721.mintBatch(recipients, hashes, vcCids, metaCids);
            uint256 gas721 = g1 - gasleft();

            vm.prank(university);
            uint256 g2 = gasleft();
            erc721a.mintBatch(recipients, hashes, vcCids, metaCids);
            uint256 gas721a = g2 - gasleft();

            _logRow("B_distinct_recipients", n, gas721, gas721a);
        }
    }

    function _buildPayloads(
        uint256 n
    ) internal pure returns (bytes32[] memory hashes, string[] memory vcCids, string[] memory metaCids) {
        hashes = new bytes32[](n);
        vcCids = new string[](n);
        metaCids = new string[](n);
        for (uint256 i = 0; i < n; i++) {
            hashes[i] = keccak256(abi.encodePacked("bench-vc-", i));
            vcCids[i] = VC_CID;
            metaCids[i] = META_CID;
        }
    }

    function _logRow(string memory scenario, uint256 n, uint256 gas721, uint256 gas721a) internal pure {
        int256 saved = int256(gas721) - int256(gas721a);
        int256 pctBps = (saved * 10000) / int256(gas721);
        console2.log(
            string.concat(
                scenario,
                ",",
                vm.toString(n),
                ",",
                vm.toString(gas721),
                ",",
                vm.toString(gas721a),
                ",",
                vm.toString(saved),
                ",",
                vm.toString(pctBps),
                "bps"
            )
        );
    }
}
