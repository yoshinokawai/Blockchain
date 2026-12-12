import type { DidString, HexAddress } from "@ed-blockchain/shared-types";
import { ETHEREUM_DID_REGISTRY_ABI } from "@ed-blockchain/contracts/exports";
import { stringToHex, type PublicClient } from "viem";

export const VERI_KEY_DELEGATE_TYPE = stringToHex("veriKey", { size: 32 });

export interface ParsedEthrDid {
  readonly network: "amoy" | "anvil";
  readonly address: HexAddress;
}

/**
 * Format an EVM address into a `did:ethr` identifier for Polygon Amoy or Anvil.
 */
export function formatEthrDid(chainId: number, address: HexAddress): DidString {
  const network = chainId === 80002 ? "amoy" : "anvil";
  return `did:ethr:${network}:${address.toLowerCase()}` as DidString;
}

/**
 * Parse and strictly validate a `did:ethr` identifier.
 * ADR-003: Never silently fallback to `did:key` at runtime.
 */
export function parseEthrDid(did: string): ParsedEthrDid {
  const match = /^did:ethr:(amoy|anvil):(0x[a-fA-F0-9]{40})$/.exec(did);
  if (!match) {
    throw new Error(`Invalid or unsupported DID (expected did:ethr:<amoy|anvil>:0x...): ${did}`);
  }
  return {
    network: match[1] as "amoy" | "anvil",
    address: match[2]!.toLowerCase() as HexAddress
  };
}

/**
 * Resolve current active controller (`identityOwner`) for a `did:ethr` on EthereumDIDRegistry,
 * and optionally check if a delegate signing key is valid.
 */
export async function resolveEthrDidController(
  did: DidString,
  didRegistryAddress: HexAddress,
  publicClient: PublicClient,
  candidateSigner?: HexAddress
): Promise<{
  readonly identityAddress: HexAddress;
  readonly controllerAddress: HexAddress;
  readonly isAuthorizedSigner: boolean;
}> {
  const parsed = parseEthrDid(did);

  const controllerAddress = (await publicClient.readContract({
    address: didRegistryAddress,
    abi: ETHEREUM_DID_REGISTRY_ABI,
    functionName: "identityOwner",
    args: [parsed.address]
  })) as HexAddress;

  if (!candidateSigner) {
    return {
      identityAddress: parsed.address,
      controllerAddress,
      isAuthorizedSigner: true
    };
  }

  if (candidateSigner.toLowerCase() === controllerAddress.toLowerCase()) {
    return {
      identityAddress: parsed.address,
      controllerAddress,
      isAuthorizedSigner: true
    };
  }

  const isValidDelegate = (await publicClient.readContract({
    address: didRegistryAddress,
    abi: ETHEREUM_DID_REGISTRY_ABI,
    functionName: "validDelegate",
    args: [parsed.address, VERI_KEY_DELEGATE_TYPE, candidateSigner]
  })) as boolean;

  return {
    identityAddress: parsed.address,
    controllerAddress,
    isAuthorizedSigner: isValidDelegate
  };
}
