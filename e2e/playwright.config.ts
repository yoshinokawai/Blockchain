/**
 * Playwright E2E Configuration (2 Core Flows — Scope-Trimmed Plan).
 * Uses local Anvil node + web-portal on http://localhost:3000.
 */
export default {
  testDir: "./flows",
  timeout: 30_000,
  retries: 1,
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    trace: "on-first-retry"
  }
};
