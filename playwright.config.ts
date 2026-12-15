import { defineConfig } from "@playwright/test";

const MOCK = "http://127.0.0.1:4020";
const DEAD = "http://127.0.0.1:9";

/**
 * Two app servers from one build:
 *  - :3200 wired to the local upstream mock, which replays trimmed real responses
 *  - :3201 with every upstream unreachable, so each "not checked" state is exercised
 * Run `npm run build` first.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  fullyParallel: false,
  reporter: process.env.CI ? "github" : "list",
  use: {
    trace: "off",
    // Point at a local Chromium when the bundled one is not installed (PW_CHROMIUM_PATH=/path/to/chrome).
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: [
    {
      command: "node tests/e2e/mock/upstream.mjs",
      url: `${MOCK}/health`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "PORT=3200 HOSTNAME=127.0.0.1 node .next/standalone/server.js",
      url: "http://127.0.0.1:3200/api/health",
      reuseExistingServer: !process.env.CI,
      env: {
        DEXSCREENER_URL: `${MOCK}/dex`,
        RUGCHECK_URL: `${MOCK}/rug`,
        GOPLUS_URL: `${MOCK}/gp`,
        HONEYPOT_URL: `${MOCK}/hp`,
        GECKOTERMINAL_URL: `${MOCK}/gt`,
        SOLANA_RPC_URL: `${MOCK}/rpc`,
        SITE_READS: "off",
        API_RATE_LIMIT_PER_MINUTE: "0",
      },
    },
    {
      command: "PORT=3201 HOSTNAME=127.0.0.1 node .next/standalone/server.js",
      url: "http://127.0.0.1:3201/api/health",
      reuseExistingServer: !process.env.CI,
      env: {
        DEXSCREENER_URL: DEAD,
        RUGCHECK_URL: DEAD,
        GOPLUS_URL: DEAD,
        HONEYPOT_URL: DEAD,
        GECKOTERMINAL_URL: DEAD,
        SOLANA_RPC_URL: DEAD,
        SITE_READS: "off",
        API_RATE_LIMIT_PER_MINUTE: "0",
      },
    },
  ],
});
