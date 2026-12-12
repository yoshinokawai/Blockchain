// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {EthereumDIDRegistry} from "../src/EthereumDIDRegistry.sol";
import {IssuerRegistry} from "../src/IssuerRegistry.sol";
import {AcademicCredential} from "../src/AcademicCredential.sol";

/// @notice Deploy EthereumDIDRegistry, IssuerRegistry, and AcademicCredential
///         to Anvil Local (31337) or Polygon Amoy (80002).
contract DeployScript is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);

        vm.startBroadcast(deployerPrivateKey);

        EthereumDIDRegistry didRegistry = new EthereumDIDRegistry();
        IssuerRegistry issuerRegistry = new IssuerRegistry(deployer);
        AcademicCredential credential = new AcademicCredential(
            "ED-Blockchain Academic Credential",
            "EDB-CRED",
            deployer,
            address(issuerRegistry)
        );

        // Register deployer as initial demo university issuer
        string memory demoDid = string.concat(
            block.chainid == 80002 ? "did:ethr:amoy:" : "did:ethr:anvil:",
            vm.toString(deployer)
        );
        issuerRegistry.registerIssuer(deployer, demoDid, "ED-Blockchain Demo University");

        vm.stopBroadcast();

        console2.log("=== ED-Blockchain Deployment Complete ===");
        console2.log("Chain ID:            ", block.chainid);
        console2.log("EthereumDIDRegistry: ", address(didRegistry));
        console2.log("IssuerRegistry:      ", address(issuerRegistry));
        console2.log("AcademicCredential:  ", address(credential));
    }
}
