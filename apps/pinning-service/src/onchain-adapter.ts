import {
  createWalletClient,
  decodeEventLog,
  http,
  parseEther,
  type PublicClient
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry } from "viem/chains";
import {
  ACADEMIC_CREDENTIAL_ABI,
  ISSUER_REGISTRY_ABI,
  SOCIAL_RECOVERY_ACCOUNT_ABI,
  SOCIAL_RECOVERY_FACTORY_ABI
} from "@ed-blockchain/contracts/exports";
import {
  W3C_VC_CONTEXT_V1,
  createCompactQrPresentation,
  issueJwtVc
} from "@ed-blockchain/ssi-core";
import type {
  AcademicCredentialVC,
  DidString,
  HexAddress,
  HexBytes32,
  PublicCredentialMetadata
} from "@ed-blockchain/shared-types";
import type { DirectoryOnChainAdapter } from "./directory.js";
import type { IpfsPinStore } from "./pin-store.js";

const ANVIL_ADMIN_PRIVATE_KEY =
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" as const;
const ERC4337_ENTRYPOINT_V07 = "0x0000000071727De22E5E9d8BAf0edAc6f37da032" as HexAddress;

const CREDENTIAL_ISSUED_EVENT_ABI = [
  {
    type: "event",
    name: "CredentialIssued",
    inputs: [
      { indexed: true, name: "tokenId", type: "uint256" },
      { indexed: true, name: "recipient", type: "address" },
      { indexed: true, name: "issuer", type: "address" },
      { indexed: false, name: "vcHash", type: "bytes32" },
      { indexed: false, name: "vcCid", type: "string" },
      { indexed: false, name: "metadataCid", type: "string" }
    ]
  }
] as const;

const RECOVERY_INITIATED_EVENT_ABI = [
  {
    type: "event",
    name: "RecoveryInitiated",
    inputs: [
      { indexed: true, name: "recoveryId", type: "uint256" },
      { indexed: true, name: "initiator", type: "address" },
      { indexed: true, name: "proposedOwner", type: "address" }
    ]
  }
] as const;

export interface AnvilAdapterParams {
  readonly chainId: number;
  readonly rpcUrl: string;
  readonly publicClient: PublicClient;
  readonly pinStore: IpfsPinStore;
  readonly issuerRegistryAddress: HexAddress;
  readonly credentialContractAddress: HexAddress;
  readonly accountFactoryAddress?: HexAddress;
}

export function createAnvilDirectoryAdapter(params: AnvilAdapterParams): DirectoryOnChainAdapter {
  const {
    chainId,
    rpcUrl,
    publicClient,
    pinStore,
    issuerRegistryAddress,
    credentialContractAddress,
    accountFactoryAddress
  } = params;

  const makeWallet = (privateKey: HexBytes32) =>
    createWalletClient({
      account: privateKeyToAccount(privateKey),
      chain: foundry,
      transport: http(rpcUrl)
    });

  async function buildAndPinSignedVc(input: {
    readonly institution: {
      readonly privateKey: HexBytes32;
      readonly did: DidString;
      readonly name: string;
      readonly signatureCode: string;
    };
    readonly studentId: string;
    readonly fullName: string;
    readonly degreeTitle: string;
    readonly major: string;
    readonly graduationYear: number;
    readonly holderDid: DidString;
    readonly encryptedPdfCid: string;
  }) {
    const issuerAccount = privateKeyToAccount(input.institution.privateKey);
    const issuedAtIso = new Date().toISOString();
    const metadata: PublicCredentialMetadata = {
      schemaVersion: "1.0.0",
      studentId: input.studentId,
      studentFullName: input.fullName,
      degreeTitle: input.degreeTitle,
      major: input.major,
      graduationYear: input.graduationYear,
      institutionName: input.institution.name,
      issuerDid: input.institution.did,
      issuedAt: issuedAtIso,
      encryptedPdfCid: input.encryptedPdfCid
    };

    const pinnedMeta = await pinStore.pinJson(
      metadata,
      `ed-metadata-${input.studentId}-${Date.now()}`
    );

    const vc: AcademicCredentialVC = {
      "@context": [W3C_VC_CONTEXT_V1],
      id: `urn:uuid:ed-${input.institution.signatureCode}-${input.studentId}-${Date.now()}`,
      type: ["VerifiableCredential", "AcademicCredential"],
      issuer: {
        id: input.institution.did,
        name: input.institution.name,
        signatureCode: input.institution.signatureCode
      },
      issuanceDate: issuedAtIso,
      credentialSubject: {
        id: input.holderDid,
        studentId: input.studentId,
        fullName: input.fullName,
        degreeTitle: input.degreeTitle,
        major: input.major,
        graduationYear: input.graduationYear,
        publicMetadataCid: pinnedMeta.cid,
        encryptedPdfCid: input.encryptedPdfCid
      },
      onChainRef: {
        chainId,
        contractAddress: credentialContractAddress,
        tokenId: "pending",
        vcHash: "0x0000000000000000000000000000000000000000000000000000000000000000"
      }
    };

    const { jwt, vcHash } = await issueJwtVc(vc, (msg) =>
      issuerAccount.signMessage({ message: msg })
    );
    const pinnedVc = await pinStore.pinJson({ jwt }, `ed-vc-${input.studentId}-${Date.now()}`);
    return { vcHash, vcCid: pinnedVc.cid, metadataCid: pinnedMeta.cid };
  }

  function extractIssuedTokenId(
    logs: readonly { address: string; data: `0x${string}`; topics: readonly `0x${string}`[] }[]
  ): string {
    for (const log of logs) {
      if (log.address.toLowerCase() !== credentialContractAddress.toLowerCase()) continue;
      try {
        const decoded = decodeEventLog({
          abi: CREDENTIAL_ISSUED_EVENT_ABI,
          data: log.data,
          topics: log.topics as [`0x${string}`, ...`0x${string}`[]]
        });
        if (decoded.eventName === "CredentialIssued") {
          return decoded.args.tokenId.toString();
        }
      } catch {
        // Ignore unrelated ERC721A Transfer/Locked/Revoked logs
      }
    }
    throw new Error("Could not extract tokenId from CredentialIssued event");
  }

  return {
    chainId,
    credentialContractAddress,

    async registerUniversityOnChain(uni) {
      const adminWallet = makeWallet(ANVIL_ADMIN_PRIVATE_KEY);

      const fundTx = await adminWallet.sendTransaction({
        to: uni.issuerAddress,
        value: parseEther("1")
      });
      await publicClient.waitForTransactionReceipt({ hash: fundTx });

      const regTx = await adminWallet.writeContract({
        address: issuerRegistryAddress,
        abi: ISSUER_REGISTRY_ABI,
        functionName: "registerIssuerWithCode",
        args: [uni.issuerAddress, uni.did, uni.name, uni.signatureCode]
      });
      await publicClient.waitForTransactionReceipt({ hash: regTx });

      const [issuerRole, revokerRole] = await Promise.all([
        publicClient.readContract({
          address: credentialContractAddress,
          abi: ACADEMIC_CREDENTIAL_ABI,
          functionName: "ISSUER_ROLE"
        }),
        publicClient.readContract({
          address: credentialContractAddress,
          abi: ACADEMIC_CREDENTIAL_ABI,
          functionName: "REVOKER_ROLE"
        })
      ]);

      for (const role of [issuerRole, revokerRole]) {
        const roleTx = await adminWallet.writeContract({
          address: credentialContractAddress,
          abi: ACADEMIC_CREDENTIAL_ABI,
          functionName: "grantRole",
          args: [role, uni.issuerAddress]
        });
        await publicClient.waitForTransactionReceipt({ hash: roleTx });
      }
    },

    async issueCredentialOnChain(input) {
      const issuerWallet = makeWallet(input.institution.privateKey);
      const { vcHash, vcCid, metadataCid } = await buildAndPinSignedVc(input);

      const txHash = await issuerWallet.writeContract({
        address: credentialContractAddress,
        abi: ACADEMIC_CREDENTIAL_ABI,
        functionName: "mintSingle",
        args: [input.holderAddress, vcHash, vcCid, metadataCid]
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
      const tokenId = extractIssuedTokenId(receipt.logs);

      return { tokenId, vcCid, metadataCid, txHash };
    },

    async revokeCredentialOnChain(input) {
      const issuerWallet = makeWallet(input.institution.privateKey);
      const txHash = await issuerWallet.writeContract({
        address: credentialContractAddress,
        abi: ACADEMIC_CREDENTIAL_ABI,
        functionName: "revoke",
        args: [BigInt(input.tokenId), input.reasonHash]
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return { txHash };
    },

    async reissueCredentialOnChain(input) {
      const issuerWallet = makeWallet(input.institution.privateKey);
      const { vcHash, vcCid, metadataCid } = await buildAndPinSignedVc({
        institution: input.institution,
        studentId: input.student.studentId,
        fullName: input.student.fullName,
        degreeTitle: input.student.degreeTitle,
        major: input.student.major,
        graduationYear: input.student.graduationYear,
        holderDid: input.newHolderDid,
        encryptedPdfCid: `bafklocalpdf${input.student.studentId}${input.institution.id}`
      });

      const txHash = await issuerWallet.writeContract({
        address: credentialContractAddress,
        abi: ACADEMIC_CREDENTIAL_ABI,
        functionName: "reissue",
        args: [
          BigInt(input.oldTokenId),
          input.newHolderAddress,
          vcHash,
          vcCid,
          metadataCid,
          input.reasonHash
        ]
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
      const newTokenId = extractIssuedTokenId(receipt.logs);
      return { newTokenId, vcCid, metadataCid, txHash };
    },

    async deploySocialRecoveryAccountOnChain(input) {
      if (!accountFactoryAddress) {
        throw new Error(
          "Chưa cấu hình NEXT_PUBLIC_ACCOUNT_FACTORY_ADDRESS (SocialRecoveryAccountFactory)."
        );
      }
      const adminWallet = makeWallet(ANVIL_ADMIN_PRIVATE_KEY);

      for (const guardianAddr of input.guardianAddresses.slice(0, 2)) {
        const fTx = await adminWallet.sendTransaction({
          to: guardianAddr,
          value: parseEther("0.2")
        });
        await publicClient.waitForTransactionReceipt({ hash: fTx });
      }

      const factoryArgs = [
        input.initialOwner,
        ERC4337_ENTRYPOINT_V07,
        [...input.guardianAddresses],
        BigInt(input.threshold),
        BigInt(input.recoveryDelay),
        input.salt
      ] as const;

      const predicted = (await publicClient.readContract({
        address: accountFactoryAddress,
        abi: SOCIAL_RECOVERY_FACTORY_ABI,
        functionName: "getAddress",
        args: factoryArgs
      })) as HexAddress;

      const txHash = await adminWallet.writeContract({
        address: accountFactoryAddress,
        abi: SOCIAL_RECOVERY_FACTORY_ABI,
        functionName: "createAccount",
        args: factoryArgs
      });
      await publicClient.waitForTransactionReceipt({ hash: txHash });
      return { accountAddress: predicted, txHash };
    },

    async executeSocialRecoveryOnChain(input) {
      const g1Wallet = makeWallet(input.guardian1PrivateKey);
      const g2Wallet = makeWallet(input.guardian2PrivateKey);

      const initiateTxHash = await g1Wallet.writeContract({
        address: input.accountAddress,
        abi: SOCIAL_RECOVERY_ACCOUNT_ABI,
        functionName: "initiateRecovery",
        args: [input.newOwner]
      });
      const initReceipt = await publicClient.waitForTransactionReceipt({ hash: initiateTxHash });

      let recoveryId = "";
      for (const log of initReceipt.logs) {
        if (log.address.toLowerCase() !== input.accountAddress.toLowerCase()) continue;
        try {
          const decoded = decodeEventLog({
            abi: RECOVERY_INITIATED_EVENT_ABI,
            data: log.data,
            topics: log.topics as [`0x${string}`, ...`0x${string}`[]]
          });
          if (decoded.eventName === "RecoveryInitiated") {
            recoveryId = decoded.args.recoveryId.toString();
            break;
          }
        } catch {
          // Ignore RecoveryApproved log
        }
      }
      if (!recoveryId) {
        const nonce = await publicClient.readContract({
          address: input.accountAddress,
          abi: SOCIAL_RECOVERY_ACCOUNT_ABI,
          functionName: "recoveryNonce"
        });
        recoveryId = nonce.toString();
      }

      const approveTxHash = await g2Wallet.writeContract({
        address: input.accountAddress,
        abi: SOCIAL_RECOVERY_ACCOUNT_ABI,
        functionName: "approveRecovery",
        args: [BigInt(recoveryId)]
      });
      await publicClient.waitForTransactionReceipt({ hash: approveTxHash });

      const executeTxHash = await g1Wallet.writeContract({
        address: input.accountAddress,
        abi: SOCIAL_RECOVERY_ACCOUNT_ABI,
        functionName: "executeRecovery",
        args: [BigInt(recoveryId)]
      });
      await publicClient.waitForTransactionReceipt({ hash: executeTxHash });

      return { recoveryId, initiateTxHash, approveTxHash, executeTxHash };
    },

    async signCompactQr(input) {
      const holderAccount = privateKeyToAccount(input.holderPrivateKey);
      return createCompactQrPresentation(
        {
          chainId: input.chainId,
          contractAddress: input.contractAddress,
          tokenId: input.tokenId,
          holderDid: input.holderDid,
          nonce: `n-${Date.now()}`
        },
        (msg) => holderAccount.signMessage({ message: msg })
      );
    }
  };
}
