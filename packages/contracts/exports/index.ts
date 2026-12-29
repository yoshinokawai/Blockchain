import type { HexAddress } from "@ed-blockchain/shared-types";

export interface NetworkDeployment {
  readonly chainId: number;
  readonly issuerRegistry: HexAddress;
  readonly academicCredential: HexAddress;
  readonly ethereumDidRegistry: HexAddress;
  readonly deployedAt: string;
}

/**
 * Populated after deploying to Anvil (31337) or Polygon Amoy (80002).
 */
export const DEPLOYMENTS: Partial<Record<number, NetworkDeployment>> = {};

export const ETHEREUM_DID_REGISTRY_ABI = [
  {
    type: "function",
    name: "identityOwner",
    stateMutability: "view",
    inputs: [{ name: "identity", type: "address" }],
    outputs: [{ name: "", type: "address" }]
  },
  {
    type: "function",
    name: "validDelegate",
    stateMutability: "view",
    inputs: [
      { name: "identity", type: "address" },
      { name: "delegateType", type: "bytes32" },
      { name: "delegate", type: "address" }
    ],
    outputs: [{ name: "", type: "bool" }]
  }
] as const;

/**
 * Minimal typed ABI for `IssuerRegistry` (consumed by viem in pinning-service, ssi-core, web-portal).
 */
export const ISSUER_REGISTRY_ABI = [
  {
    type: "function",
    name: "isActiveIssuer",
    stateMutability: "view",
    inputs: [{ name: "issuer", type: "address" }],
    outputs: [{ name: "", type: "bool" }]
  },
  {
    type: "function",
    name: "getIssuer",
    stateMutability: "view",
    inputs: [{ name: "issuer", type: "address" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "issuerAddress", type: "address" },
          { name: "did", type: "string" },
          { name: "institutionName", type: "string" },
          { name: "isActive", type: "bool" },
          { name: "registeredAt", type: "uint64" },
          { name: "deactivatedAt", type: "uint64" }
        ]
      }
    ]
  },
  {
    type: "function",
    name: "getIssuerAddressByDid",
    stateMutability: "view",
    inputs: [{ name: "did", type: "string" }],
    outputs: [{ name: "", type: "address" }]
  },
  {
    type: "function",
    name: "registerIssuer",
    stateMutability: "nonpayable",
    inputs: [
      { name: "issuer", type: "address" },
      { name: "did", type: "string" },
      { name: "institutionName", type: "string" }
    ],
    outputs: []
  },
  {
    type: "function",
    name: "registerIssuerWithCode",
    stateMutability: "nonpayable",
    inputs: [
      { name: "issuer", type: "address" },
      { name: "did", type: "string" },
      { name: "institutionName", type: "string" },
      { name: "signatureCode", type: "string" }
    ],
    outputs: []
  },
  {
    type: "function",
    name: "getIssuerSignatureCode",
    stateMutability: "view",
    inputs: [{ name: "issuer", type: "address" }],
    outputs: [{ name: "", type: "string" }]
  },
  {
    type: "function",
    name: "getIssuerAddressBySignatureCode",
    stateMutability: "view",
    inputs: [{ name: "signatureCode", type: "string" }],
    outputs: [{ name: "", type: "address" }]
  }
] as const;

/**
 * Minimal typed ABI for `AcademicCredential` (ERC721A + ERC-5192 Soulbound + Revocation).
 */
export const ACADEMIC_CREDENTIAL_ABI = [
  {
    type: "function",
    name: "ownerOf",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [{ name: "", type: "address" }]
  },
  {
    type: "function",
    name: "locked",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [{ name: "", type: "bool" }]
  },
  {
    type: "function",
    name: "isRevoked",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [{ name: "", type: "bool" }]
  },
  {
    type: "function",
    name: "getCredential",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "vcHash", type: "bytes32" },
          { name: "vcCid", type: "string" },
          { name: "metadataCid", type: "string" },
          { name: "issuer", type: "address" },
          { name: "issuedAt", type: "uint64" }
        ]
      }
    ]
  },
  {
    type: "function",
    name: "getRevocation",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "isRevoked", type: "bool" },
          { name: "revokedAt", type: "uint64" },
          { name: "reasonHash", type: "bytes32" }
        ]
      }
    ]
  },
  {
    type: "function",
    name: "getVerificationSnapshot",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [
      { name: "owner", type: "address" },
      {
        name: "credential",
        type: "tuple",
        components: [
          { name: "vcHash", type: "bytes32" },
          { name: "vcCid", type: "string" },
          { name: "metadataCid", type: "string" },
          { name: "issuer", type: "address" },
          { name: "issuedAt", type: "uint64" }
        ]
      },
      { name: "issuerActive", type: "bool" },
      {
        name: "revocation",
        type: "tuple",
        components: [
          { name: "isRevoked", type: "bool" },
          { name: "revokedAt", type: "uint64" },
          { name: "reasonHash", type: "bytes32" }
        ]
      }
    ]
  },
  {
    type: "function",
    name: "mintSingle",
    stateMutability: "nonpayable",
    inputs: [
      { name: "recipient", type: "address" },
      { name: "vcHash", type: "bytes32" },
      { name: "vcCid", type: "string" },
      { name: "metadataCid", type: "string" }
    ],
    outputs: [{ name: "tokenId", type: "uint256" }]
  },
  {
    type: "function",
    name: "mintBatch",
    stateMutability: "nonpayable",
    inputs: [
      { name: "recipients", type: "address[]" },
      { name: "vcHashes", type: "bytes32[]" },
      { name: "vcCids", type: "string[]" },
      { name: "metadataCids", type: "string[]" }
    ],
    outputs: [{ name: "startTokenId", type: "uint256" }]
  },
  {
    type: "function",
    name: "revoke",
    stateMutability: "nonpayable",
    inputs: [
      { name: "tokenId", type: "uint256" },
      { name: "reasonHash", type: "bytes32" }
    ],
    outputs: []
  },
  {
    type: "function",
    name: "ISSUER_ROLE",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }]
  },
  {
    type: "function",
    name: "REVOKER_ROLE",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }]
  },
  {
    type: "function",
    name: "grantRole",
    stateMutability: "nonpayable",
    inputs: [
      { name: "role", type: "bytes32" },
      { name: "account", type: "address" }
    ],
    outputs: []
  },
  {
    type: "function",
    name: "reissue",
    stateMutability: "nonpayable",
    inputs: [
      { name: "oldTokenId", type: "uint256" },
      { name: "newRecipient", type: "address" },
      { name: "newVcHash", type: "bytes32" },
      { name: "newVcCid", type: "string" },
      { name: "newMetadataCid", type: "string" },
      { name: "reasonHash", type: "bytes32" }
    ],
    outputs: [{ name: "newTokenId", type: "uint256" }]
  }
] as const;

export const SOCIAL_RECOVERY_FACTORY_ABI = [
  {
    type: "function",
    name: "createAccount",
    stateMutability: "nonpayable",
    inputs: [
      { name: "initialOwner", type: "address" },
      { name: "entryPoint", type: "address" },
      { name: "guardians", type: "address[]" },
      { name: "threshold", type: "uint256" },
      { name: "recoveryDelay", type: "uint256" },
      { name: "salt", type: "bytes32" }
    ],
    outputs: [{ name: "account", type: "address" }]
  },
  {
    type: "function",
    name: "getAddress",
    stateMutability: "view",
    inputs: [
      { name: "initialOwner", type: "address" },
      { name: "entryPoint", type: "address" },
      { name: "guardians", type: "address[]" },
      { name: "threshold", type: "uint256" },
      { name: "recoveryDelay", type: "uint256" },
      { name: "salt", type: "bytes32" }
    ],
    outputs: [{ name: "", type: "address" }]
  }
] as const;

export const SOCIAL_RECOVERY_ACCOUNT_ABI = [
  {
    type: "function",
    name: "owner",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }]
  },
  {
    type: "function",
    name: "threshold",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }]
  },
  {
    type: "function",
    name: "recoveryNonce",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }]
  },
  {
    type: "function",
    name: "getGuardians",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address[]" }]
  },
  {
    type: "function",
    name: "isValidSignature",
    stateMutability: "view",
    inputs: [
      { name: "hash", type: "bytes32" },
      { name: "signature", type: "bytes" }
    ],
    outputs: [{ name: "magicValue", type: "bytes4" }]
  },
  {
    type: "function",
    name: "initiateRecovery",
    stateMutability: "nonpayable",
    inputs: [{ name: "newOwner", type: "address" }],
    outputs: [{ name: "recoveryId", type: "uint256" }]
  },
  {
    type: "function",
    name: "approveRecovery",
    stateMutability: "nonpayable",
    inputs: [{ name: "recoveryId", type: "uint256" }],
    outputs: []
  },
  {
    type: "function",
    name: "executeRecovery",
    stateMutability: "nonpayable",
    inputs: [{ name: "recoveryId", type: "uint256" }],
    outputs: []
  },
  {
    type: "function",
    name: "cancelRecovery",
    stateMutability: "nonpayable",
    inputs: [{ name: "recoveryId", type: "uint256" }],
    outputs: []
  }
] as const;
