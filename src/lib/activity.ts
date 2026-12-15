import type { Wallet, WalletEvent } from "@/lib/wallets";

/**
 * Turns raw wallet history into buys and sells. Pure: the fetching happens in the browser
 * (your own Solana RPC or Helius key, and Blockscout, which blocks server-side reads).
 * A buy is a token arriving while SOL, ETH or a stablecoin leaves in the same transaction.
 */

/** Transactions read per Solana wallet: fewer through Tripwire's server, which shares the public RPC. */
export const SOLANA_TX_OWN_RPC = 20;
export const SOLANA_TX_SHARED = 12;

const SOL_QUOTES = new Set([
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
]);

interface TokenBalance {
  owner?: string;
  mint?: string;
  uiTokenAmount?: { uiAmount?: number | null };
}

export interface SolanaTx {
  blockTime?: number | null;
  meta?: {
    err?: unknown;
    preBalances?: number[];
    postBalances?: number[];
    preTokenBalances?: TokenBalance[];
    postTokenBalances?: TokenBalance[];
  } | null;
  transaction?: { message?: { accountKeys?: (string | { pubkey?: string })[] } };
}

export function solanaEvents(w: Wallet, signature: string, tx: SolanaTx | null): WalletEvent[] {
  if (!tx?.meta || tx.meta.err) return [];
  const d: Record<string, number> = {};
  for (const b of tx.meta.preTokenBalances ?? [])
    if (b.owner === w.address && b.mint) d[b.mint] = (d[b.mint] ?? 0) - (b.uiTokenAmount?.uiAmount ?? 0);
  for (const b of tx.meta.postTokenBalances ?? [])
    if (b.owner === w.address && b.mint) d[b.mint] = (d[b.mint] ?? 0) + (b.uiTokenAmount?.uiAmount ?? 0);
  const keys = (tx.transaction?.message?.accountKeys ?? []).map((k) => (typeof k === "string" ? k : k.pubkey));
  const i = keys.indexOf(w.address);
  const pre = tx.meta.preBalances?.[i];
  const post = tx.meta.postBalances?.[i];
  const solD = i >= 0 && pre !== undefined && post !== undefined ? (post - pre) / 1e9 : 0;
  const quoteOut = solD < -0.001 || [...SOL_QUOTES].some((m) => (d[m] ?? 0) < 0);
  const quoteIn = solD > 0.001 || [...SOL_QUOTES].some((m) => (d[m] ?? 0) > 0);
  const time = (tx.blockTime ?? 0) * 1000;
  const out: WalletEvent[] = [];
  for (const [mint, amt] of Object.entries(d)) {
    if (SOL_QUOTES.has(mint) || Math.abs(amt) < 1e-9) continue;
    const side = amt > 0 ? (quoteOut ? "buy" : "in") : quoteIn ? "sell" : "out";
    out.push({ wallet: w, chain: "solana", token: mint, amount: Math.abs(amt), usd: null, side, time, tx: signature });
  }
  return out;
}

export interface BlockscoutTransfer {
  timestamp?: string;
  transaction_hash?: string;
  from?: { hash?: string };
  to?: { hash?: string };
  total?: { value?: string; decimals?: string | null };
  token?: {
    address_hash?: string;
    address?: string;
    symbol?: string | null;
    decimals?: string | null;
    exchange_rate?: string | null;
    reputation?: string | null;
  };
}

const QUOTE_SYMBOLS = new Set([
  "WETH",
  "ETH",
  "USDC",
  "USDT",
  "DAI",
  "USDBC",
  "USDC.E",
  "WPOL",
  "WMATIC",
  "POL",
  "WXDAI",
  "XDAI",
  "USDT0",
  "WBTC",
  "CBBTC",
]);

/**
 * `nativeOut` holds hashes of the wallet's own transactions that sent native coin (ETH, POL, xDAI).
 * A swap paid in native coin shows no outgoing token transfer, so without it a buy reads as "received".
 */
export function blockscoutEvents(
  w: Wallet,
  items: BlockscoutTransfer[],
  nativeOut: Set<string> = new Set(),
): WalletEvent[] {
  const me = w.address.toLowerCase();
  const byTx = new Map<
    string,
    {
      time: number;
      d: Record<string, number>;
      meta: Record<string, { symbol?: string; rate: number | null; scam: boolean }>;
    }
  >();
  for (const it of items) {
    const tok = String(it.token?.address_hash ?? it.token?.address ?? "").toLowerCase();
    if (!tok || !it.transaction_hash) continue;
    const dec = Number(it.total?.decimals ?? it.token?.decimals ?? 18);
    const amt = Number(it.total?.value ?? 0) / Math.pow(10, Number.isFinite(dec) ? dec : 18);
    const dir = String(it.to?.hash).toLowerCase() === me ? 1 : String(it.from?.hash).toLowerCase() === me ? -1 : 0;
    if (!dir || !Number.isFinite(amt)) continue;
    const g = byTx.get(it.transaction_hash) ?? { time: new Date(it.timestamp ?? 0).getTime(), d: {}, meta: {} };
    g.d[tok] = (g.d[tok] ?? 0) + dir * amt;
    const rate = Number(it.token?.exchange_rate);
    g.meta[tok] = {
      symbol: it.token?.symbol ?? undefined,
      rate: Number.isFinite(rate) && rate > 0 ? rate : null,
      scam: it.token?.reputation === "scam",
    };
    byTx.set(it.transaction_hash, g);
  }
  const out: WalletEvent[] = [];
  for (const [tx, g] of byTx) {
    // A quote is a well-known quote symbol that Blockscout also prices, so a fake "USDC" does not count.
    const isQ = (tok: string) =>
      QUOTE_SYMBOLS.has(String(g.meta[tok]?.symbol ?? "").toUpperCase()) && g.meta[tok]?.rate !== null;
    const qOut = nativeOut.has(tx.toLowerCase()) || Object.keys(g.d).some((q) => isQ(q) && g.d[q] < 0);
    const qIn = Object.keys(g.d).some((q) => isQ(q) && g.d[q] > 0);
    for (const [tok, amt] of Object.entries(g.d)) {
      if (isQ(tok) || Math.abs(amt) < 1e-12 || g.meta[tok]?.scam) continue;
      const m = g.meta[tok];
      out.push({
        wallet: w,
        chain: w.chain,
        token: tok,
        symbol: m.symbol,
        amount: Math.abs(amt),
        usd: m.rate ? Math.abs(amt) * m.rate : null,
        side: amt > 0 ? (qOut ? "buy" : "in") : qIn ? "sell" : "out",
        time: g.time,
        tx,
      });
    }
  }
  return out;
}
