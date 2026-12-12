export interface NetworkConfig {
  readonly chainId: number;
  readonly name: string;
  readonly shortName: "anvil" | "amoy";
  readonly defaultRpcUrl: string;
  readonly blockExplorerUrl?: string;
  readonly nativeCurrency: {
    readonly name: string;
    readonly symbol: string;
    readonly decimals: number;
  };
}

export const ANVIL_LOCAL: NetworkConfig = {
  chainId: 31337,
  name: "Anvil Local",
  shortName: "anvil",
  defaultRpcUrl: "http://127.0.0.1:8545",
  nativeCurrency: {
    name: "Ether",
    symbol: "ETH",
    decimals: 18
  }
};

export const POLYGON_AMOY: NetworkConfig = {
  chainId: 80002,
  name: "Polygon Amoy Testnet",
  shortName: "amoy",
  defaultRpcUrl: "https://rpc-amoy.polygon.technology",
  blockExplorerUrl: "https://amoy.polygonscan.com",
  nativeCurrency: {
    name: "POL",
    symbol: "POL",
    decimals: 18
  }
};

export const SUPPORTED_NETWORKS: Record<number, NetworkConfig> = {
  [ANVIL_LOCAL.chainId]: ANVIL_LOCAL,
  [POLYGON_AMOY.chainId]: POLYGON_AMOY
};

export function getNetworkConfig(chainId: number): NetworkConfig {
  const network = SUPPORTED_NETWORKS[chainId];
  if (!network) {
    throw new Error(`Unsupported chainId: ${chainId}. Expected 31337 (Anvil) or 80002 (Polygon Amoy).`);
  }
  return network;
}
