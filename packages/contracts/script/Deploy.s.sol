// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {EthereumDIDRegistry} from "../src/EthereumDIDRegistry.sol";
import {IssuerRegistry} from "../src/IssuerRegistry.sol";
import {AcademicCredential} from "../src/AcademicCredential.sol";
import {SocialRecoveryAccountFactory} from "../src/account/SocialRecoveryAccountFactory.sol";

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
        SocialRecoveryAccountFactory accountFactory = new SocialRecoveryAccountFactory();

        // Register initial universities with unique anti-forgery signature codes
        if (block.chainid == 31337) {
            bytes32 issuerRole = credential.ISSUER_ROLE();
            bytes32 revokerRole = credential.REVOKER_ROLE();
            address[4] memory unis = [
                deployer,
                address(0x70997970C51812dc3A010C7d01b50e0d17dc79C8),
                address(0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC),
                address(0x90F79bf6EB2c4f870365E785982E1f101E93b906)
            ];
            string[4] memory names = [
                unicode"Đại học Bách khoa Hà Nội",
                unicode"Đại học Công nghệ – ĐHQGHN",
                unicode"Đại học Kinh tế Quốc dân",
                unicode"Đại học FPT"
            ];
            string[4] memory codes = ["bk24", "cn26", "kt25", "fp27"];

            for (uint256 i = 0; i < 4; i++) {
                string memory did = string.concat("did:ethr:anvil:", vm.toString(unis[i]));
                issuerRegistry.registerIssuerWithCode(unis[i], did, names[i], codes[i]);
                if (unis[i] != deployer) {
                    credential.grantRole(issuerRole, unis[i]);
                    credential.grantRole(revokerRole, unis[i]);
                }
            }
        } else {
            string memory demoDid = string.concat("did:ethr:amoy:", vm.toString(deployer));
            issuerRegistry.registerIssuerWithCode(deployer, demoDid, "ED-Blockchain Demo University", "ed26");
        }

        vm.stopBroadcast();

        console2.log("=== ED-Blockchain Deployment Complete ===");
        console2.log("Chain ID:                     ", block.chainid);
        console2.log("EthereumDIDRegistry:          ", address(didRegistry));
        console2.log("IssuerRegistry:               ", address(issuerRegistry));
        console2.log("AcademicCredential:           ", address(credential));
        console2.log("SocialRecoveryAccountFactory: ", address(accountFactory));
    }
}
