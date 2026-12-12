import type { HexAddress } from "@ed-blockchain/shared-types";

export interface NetworkDeployment {
  readonly chainId: number;
  readonly issuerRegistry: HexAddress;
  readonly academicCredential: HexAddress;
  readonly ethereumDidRegistry: HexAddress;
  readonly deployedAt: string;
}

/**
 * Populated automatically after `forge build` and deployment scripts in Stage 2/3.
 */
export const DEPLOYMENTS: Partial<Record<number, NetworkDeployment>> = {};
