"use client";

import {
  blockscoutEvents,
  SOLANA_TX_OWN_RPC,
  solanaEvents,
  type BlockscoutTransfer,
  type SolanaTx,
} from "@/lib/activity";
import { chainInfo, normAddr } from "@/lib/chains";
import type { Wallet, WalletEvent } from "@/lib/wallets";

/**
 * Reads your wallets' recent history straight from this browser: Solana through your RPC or
 * Helius key, EVM chains through Blockscout. Nothing passes through Tripwire's server except
 * the price lookup for the tokens found.
 */

async function rpc<T>(url: string, method: string, params: unknown[], signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal,
  });
  if (res.status === 429)
    throw new Error("the Solana RPC is rate limiting, add a Helius key or your own RPC in Settings");
  if (!res.ok) throw new Error(`the Solana RPC answered ${res.status}`);
  const j = (await res.json()) as { result?: T; error?: { message?: string } };
  if (j.error) throw new Error(`the Solana RPC said: ${j.error.message ?? "error"}`);
  return j.result as T;
}

async function pool<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}

/**
 * With your own Helius key or RPC, reads straight from this browser. Without one, asks Tripwire's
 * server, because the public Solana RPC refuses requests made from web pages.
 */
export async function solanaActivity(w: Wallet, rpcUrl: string | null, signal?: AbortSignal): Promise<WalletEvent[]> {
  if (!rpcUrl) {
    const res = await fetch(`/api/wallet/solana?address=${encodeURIComponent(w.address)}`, { signal });
    const j = (await res.json().catch(() => null)) as { events?: Omit<WalletEvent, "wallet">[]; error?: string } | null;
    if (!res.ok || !j?.events) throw new Error(j?.error ?? `Tripwire's server answered ${res.status}`);
    return j.events.map((e) => ({ ...e, wallet: w }));
  }
  const sigs = await rpc<{ signature: string; err: unknown }[]>(
    rpcUrl,
    "getSignaturesForAddress",
    [w.address, { limit: SOLANA_TX_OWN_RPC }],
    signal,
  );
  const ok = sigs.filter((s) => !s.err).map((s) => s.signature);
  const txs = await pool(ok, 3, (sig) =>
    rpc<SolanaTx | null>(
      rpcUrl,
      "getTransaction",
      [sig, { encoding: "json", maxSupportedTransactionVersion: 0, commitment: "confirmed" }],
      signal,
    ),
  );
  return ok.flatMap((sig, i) => solanaEvents(w, sig, txs[i]));
}

async function bsGet<T>(url: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal, headers: { accept: "application/json" } });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error("Blockscout could not be reached from this browser");
  }
  if (res.status === 429) throw new Error("Blockscout is rate limiting, try again in a minute");
  if (!res.ok) throw new Error(`Blockscout answered ${res.status}`);
  return (await res.json()) as T;
}

export async function evmActivity(w: Wallet, signal?: AbortSignal): Promise<WalletEvent[]> {
  const host = chainInfo(w.chain).bs;
  if (!host) throw new Error(`Blockscout does not cover ${chainInfo(w.chain).name} in Tripwire`);
  const a = encodeURIComponent(w.address);
  const [transfers, txs] = await Promise.all([
    bsGet<{ items?: BlockscoutTransfer[] }>(
      `https://${host}/api/v2/addresses/${a}/token-transfers?type=ERC-20`,
      signal,
    ),
    bsGet<{ items?: { hash?: string; value?: string; from?: { hash?: string } }[] }>(
      `https://${host}/api/v2/addresses/${a}/transactions?filter=from`,
      signal,
    ).catch(() => ({ items: [] })),
  ]);
  const me = w.address.toLowerCase();
  const nativeOut = new Set(
    (txs.items ?? [])
      .filter((t) => t.hash && String(t.from?.hash).toLowerCase() === me && t.value && t.value !== "0")
      .map((t) => String(t.hash).toLowerCase()),
  );
  return blockscoutEvents(w, transfers.items ?? [], nativeOut);
}

export interface WalletRead {
  wallet: Wallet;
  events: WalletEvent[];
  error: string | null;
}

/** Fills in symbols, and USD at today's price where the source gave none, from DexScreener via /api/prices. */
export async function pricedEvents(events: WalletEvent[], signal?: AbortSignal): Promise<WalletEvent[]> {
  const byChain = new Map<string, Set<string>>();
  for (const e of events) {
    if (e.usd !== null && e.symbol) continue;
    const set = byChain.get(e.chain) ?? new Set();
    set.add(e.token);
    byChain.set(e.chain, set);
  }
  const prices = new Map<string, { symbol: string; price: number | null }>();
  for (const [chain, set] of byChain) {
    const list = [...set].slice(0, 90);
    try {
      const res = await fetch(
        `/api/prices?chain=${encodeURIComponent(chain)}&tokens=${list.map(encodeURIComponent).join(",")}`,
        { signal },
      );
      if (!res.ok) continue;
      const j = (await res.json()) as { prices: Record<string, { symbol: string; price: number | null }> };
      for (const [k, v] of Object.entries(j.prices)) prices.set(`${chain}:${k}`, v);
    } catch {
      // Prices are a nicety: events still show without them.
    }
  }
  return events.map((e) => {
    const p = prices.get(`${e.chain}:${normAddr(e.chain, e.token)}`);
    if (!p) return e;
    return { ...e, symbol: e.symbol ?? p.symbol, usd: e.usd ?? (p.price !== null ? e.amount * p.price : null) };
  });
}
