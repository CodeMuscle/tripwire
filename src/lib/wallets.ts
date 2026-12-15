import { chainInfo, isEvmAddress, isSolanaAddress, normAddr } from "@/lib/chains";

/**
 * Your own whale and KOL list. There is no free public list of KOL or smart-money wallets,
 * so every label here comes from you. Stored in this browser only.
 */

export const WALLET_TAGS = ["Whale", "KOL", "Other"] as const;
export type WalletTag = (typeof WALLET_TAGS)[number];

export interface Wallet {
  chain: string;
  address: string;
  label: string;
  tag: WalletTag;
  added: number;
}

/** Chains whose wallet activity Tripwire can read for free: Solana by RPC, the rest by Blockscout. */
export function activityChains(): string[] {
  return ["solana", "ethereum", "base", "arbitrum", "polygon", "optimism", "gnosischain"];
}

export function walletChainFor(address: string, picked?: string): string | null {
  const a = address.trim();
  if (isSolanaAddress(a)) return "solana";
  if (isEvmAddress(a)) return picked && picked !== "solana" && chainInfo(picked).evm ? picked : "ethereum";
  return null;
}

/** An EVM wallet is the same wallet on every EVM chain, so it matches wherever it shows up. */
export function findWallet(list: Wallet[], chain: string, address: string): Wallet | undefined {
  const evm = chainInfo(chain).evm;
  const a = normAddr(chain, address);
  return list.find((w) => (w.chain === chain || (evm && chainInfo(w.chain).evm)) && normAddr(w.chain, w.address) === a);
}

export type AddResult = { ok: true; list: Wallet[]; wallet: Wallet } | { ok: false; error: string };

export function addWallet(
  list: Wallet[],
  input: { address: string; label?: string; tag?: string; chain?: string },
  now = Date.now(),
): AddResult {
  const address = String(input.address ?? "").trim();
  const chain = walletChainFor(address, input.chain);
  if (!chain) return { ok: false, error: "That is not a Solana or EVM (0x) wallet address" };
  if (input.chain && input.chain !== chain && !(chainInfo(input.chain).evm && chain !== "solana"))
    return { ok: false, error: `That is not a valid ${chainInfo(input.chain).name} wallet address` };
  if (findWallet(list, chain, address)) return { ok: false, error: "Already on your list" };
  const label = String(input.label ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  const tag = (WALLET_TAGS as readonly string[]).includes(String(input.tag)) ? (input.tag as WalletTag) : "Other";
  const wallet: Wallet = {
    chain,
    address,
    label: label || `${address.slice(0, 4)}…${address.slice(-4)}`,
    tag,
    added: now,
  };
  return { ok: true, list: [...list, wallet], wallet };
}

export function exportWallets(list: Wallet[]): string {
  return JSON.stringify(
    {
      format: "tripwire-wallets",
      version: 1,
      wallets: list.map(({ chain, address, label, tag }) => ({ chain, address, label, tag })),
    },
    null,
    2,
  );
}

export interface ImportResult {
  list: Wallet[];
  added: number;
  skipped: { address: string; reason: string }[];
}

/** Accepts Tripwire's export, a bare JSON array, or one address per line ("address, label, tag"). */
export function importWallets(list: Wallet[], text: string, now = Date.now()): ImportResult {
  let rows: { address?: string; label?: string; tag?: string; chain?: string }[] = [];
  const t = text.trim();
  if (!t) return { list, added: 0, skipped: [] };
  try {
    const j = JSON.parse(t);
    rows = Array.isArray(j) ? j : Array.isArray(j?.wallets) ? j.wallets : [];
    if (!rows.length) throw new Error("no rows");
  } catch {
    rows = t
      .split(/\r?\n/)
      .map((line) => line.split(/[,\t]/).map((x) => x.trim()))
      .filter((p) => p[0])
      .map(([address, label, tag]) => ({ address, label, tag }));
  }
  let cur = list;
  let added = 0;
  const skipped: ImportResult["skipped"] = [];
  for (const r of rows.slice(0, 500)) {
    if (!r || typeof r !== "object") continue;
    const res = addWallet(cur, { address: String(r.address ?? ""), label: r.label, tag: r.tag, chain: r.chain }, now);
    if (res.ok) {
      cur = res.list;
      added++;
    } else skipped.push({ address: String(r.address ?? ""), reason: res.error });
  }
  return { list: cur, added, skipped };
}

export interface WalletEvent {
  wallet: Wallet;
  chain: string;
  token: string;
  symbol?: string;
  amount: number;
  usd: number | null;
  side: "buy" | "sell" | "in" | "out";
  time: number;
  tx: string;
}

export interface Convergence {
  chain: string;
  token: string;
  symbol?: string;
  wallets: Wallet[];
  usd: number;
  last: number;
}

/** Coins that two or more of your wallets bought. Received and sent tokens do not count. */
export function convergence(events: WalletEvent[], min = 2): Convergence[] {
  const by = new Map<string, Convergence>();
  for (const e of events) {
    if (e.side !== "buy") continue;
    const k = `${e.chain}:${normAddr(e.chain, e.token)}`;
    const c = by.get(k) ?? { chain: e.chain, token: e.token, symbol: e.symbol, wallets: [], usd: 0, last: 0 };
    if (!c.wallets.some((w) => w.address === e.wallet.address && w.chain === e.wallet.chain)) c.wallets.push(e.wallet);
    c.usd += e.usd ?? 0;
    c.last = Math.max(c.last, e.time);
    c.symbol = c.symbol ?? e.symbol;
    by.set(k, c);
  }
  return [...by.values()]
    .filter((c) => c.wallets.length >= min)
    .sort((a, b) => b.wallets.length - a.wallets.length || b.last - a.last);
}
