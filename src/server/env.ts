import "server-only";

/**
 * Upstream base URLs. All are free and keyless; each can be pointed elsewhere (the e2e suite
 * points them at a local mock). Trailing slashes are trimmed.
 */
const trim = (s: string) => s.replace(/\/+$/, "");
const read = (k: string, d: string) => trim(process.env[k]?.trim() || d);

export const env = {
  get dexscreener() {
    return read("DEXSCREENER_URL", "https://api.dexscreener.com");
  },
  get rugcheck() {
    return read("RUGCHECK_URL", "https://api.rugcheck.xyz");
  },
  get goplus() {
    return read("GOPLUS_URL", "https://api.gopluslabs.io");
  },
  get honeypot() {
    return read("HONEYPOT_URL", "https://api.honeypot.is");
  },
  get geckoterminal() {
    return read("GECKOTERMINAL_URL", "https://api.geckoterminal.com");
  },
  /** The server's Solana RPC: the public one unless the operator sets their own (for example Helius). */
  get solanaRpc() {
    return read("SOLANA_RPC_URL", "https://api.mainnet-beta.solana.com");
  },
  /** Reading token websites for the narrative checks. Off: those checks say "not checked". */
  get siteReads() {
    return process.env.SITE_READS !== "off";
  },
  /** Requests per minute per client IP on /api/*. 0 turns the limit off. */
  get rateLimit() {
    const n = Number(process.env.API_RATE_LIMIT_PER_MINUTE ?? 60);
    return Number.isFinite(n) && n >= 0 ? n : 60;
  },
};
