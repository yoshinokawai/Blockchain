/**
 * ED-Blockchain — 2 Core Playwright E2E Flows
 *
 * Flow 1: Issuer dry-run AES-256-GCM encryption -> Holder Vault unlock & Compact QR generation
 *         -> Verifier portal loads without requiring MetaMask.
 * Flow 2: Verifier Access Grant 24h PDF route rejects missing `#k=` URL fragment (Zero-Knowledge check).
 *
 * Run with: `pnpm test:e2e` (requires `@playwright/test` and running `web-portal` at :3000).
 */
export const E2E_CORE_FLOWS = [
  {
    id: "FLOW-1-ISSUE-HOLDER-VERIFY",
    description: "Issuer encrypts PDF, Holder unlocks Vault + generates <600B QR, Verifier works walletless",
    routes: ["/issuer", "/holder", "/verifier"]
  },
  {
    id: "FLOW-2-ACCESS-GRANT-ZERO-KNOWLEDGE",
    description: "Verifier PDF route requires local #k= URL fragment and never transmits AES key to server",
    routes: ["/verifier/pdf/demo-grant-id"]
  }
] as const;
