import "server-only";
import { chainInfo } from "@/lib/chains";
import { num } from "@/lib/format";
import type {
  DexPair,
  GoPlusToken,
  GtPool,
  GtTrade,
  HoneypotResult,
  RpcHolder,
  RugReport,
  SolanaMintFacts,
} from "@/lib/types";
import { env } from "./env";
import { getJson, UpstreamError } from "./http";

const enc = encodeURIComponent;

// ---------- DexScreener ----------

export async function dexTokenPairs(address: string): Promise<DexPair[]> {
  const j = await getJson<{ pairs?: DexPair[] | null }>(`${env.dexscreener}/latest/dex/tokens/${enc(address)}`, {
    ttl: 15,
    name: "DexScreener",
  });
  return j.pairs ?? [];
}

export async function dexPair(chain: string, pair: string): Promise<DexPair[]> {
  const j = await getJson<{ pairs?: DexPair[] | null; pair?: DexPair | null }>(
    `${env.dexscreener}/latest/dex/pairs/${enc(chain)}/${enc(pair)}`,
    { ttl: 15, name: "DexScreener" },
  );
  return j.pairs ?? (j.pair ? [j.pair] : []);
}

export async function dexSearch(q: string): Promise<DexPair[]> {
  const j = await getJson<{ pairs?: DexPair[] | null }>(`${env.dexscreener}/latest/dex/search?q=${enc(q)}`, {
    ttl: 60,
    name: "DexScreener search",
  });
  return j.pairs ?? [];
}

export async function dexOrders(chain: string, address: string): Promise<{ type?: string; status?: string }[]> {
  const j = await getJson<unknown>(`${env.dexscreener}/orders/v1/${enc(chain)}/${enc(address)}`, {
    ttl: 600,
    name: "DexScreener orders",
  });
  if (Array.isArray(j)) return j;
  const o = j as { orders?: unknown };
  return Array.isArray(o?.orders) ? (o.orders as { type?: string; status?: string }[]) : [];
}

/** Prices for up to 30 tokens per call, on one chain. */
export async function dexPrices(chain: string, addresses: string[]): Promise<DexPair[]> {
  const out: DexPair[] = [];
  for (let i = 0; i < addresses.length; i += 30) {
    const part = addresses
      .slice(i, i + 30)
      .map(enc)
      .join(",");
    const j = await getJson<DexPair[] | { pairs?: DexPair[] }>(`${env.dexscreener}/tokens/v1/${enc(chain)}/${part}`, {
      ttl: 30,
      name: "DexScreener",
    });
    out.push(...(Array.isArray(j) ? j : (j.pairs ?? [])));
  }
  return out;
}

// ---------- RugCheck (Solana) ----------

export function rugReport(address: string): Promise<RugReport> {
  return getJson<RugReport>(`${env.rugcheck}/v1/tokens/${enc(address)}/report`, {
    ttl: 60,
    timeoutMs: 25_000,
    name: "RugCheck",
  });
}

// ---------- GoPlus (EVM, Tron) ----------

export async function goplus(chain: string, address: string): Promise<GoPlusToken> {
  const id = chainInfo(chain).gp;
  if (!id) throw new UpstreamError(`GoPlus does not cover ${chainInfo(chain).name}`);
  const j = await getJson<{ code?: number; message?: string; result?: Record<string, GoPlusToken> }>(
    `${env.goplus}/api/v1/token_security/${enc(id)}?contract_addresses=${enc(address)}`,
    { ttl: 60, name: "GoPlus" },
  );
  if (j.code !== 1) throw new UpstreamError(`GoPlus: ${j.message ?? "no result"}`);
  const r = j.result ?? {};
  const hit = Object.entries(r).find(([k]) => k.toLowerCase() === address.toLowerCase())?.[1] ?? Object.values(r)[0];
  if (!hit || !Object.keys(hit).length) throw new UpstreamError("GoPlus has no data for this token yet");
  return hit;
}

// ---------- honeypot.is (Ethereum, BNB Chain, Base) ----------

export function honeypot(chain: string, address: string): Promise<HoneypotResult> {
  const id = chainInfo(chain).hp;
  if (!id) return Promise.reject(new UpstreamError(`honeypot.is does not cover ${chainInfo(chain).name}`));
  return getJson<HoneypotResult>(`${env.honeypot}/v2/IsHoneypot?address=${enc(address)}&chainID=${id}`, {
    ttl: 60,
    timeoutMs: 15_000,
    name: "honeypot.is",
  });
}

// ---------- GeckoTerminal ----------

export function gtNetwork(chain: string): string | null {
  return chainInfo(chain).gt ?? null;
}

export async function gtTrades(chain: string, pool: string, minUsd: number): Promise<GtTrade[]> {
  const net = gtNetwork(chain);
  if (!net) throw new UpstreamError(`GeckoTerminal has no network for ${chainInfo(chain).name} in Tripwire yet`);
  const j = await getJson<{ data?: GtTrade[] }>(
    `${env.geckoterminal}/api/v2/networks/${enc(net)}/pools/${enc(pool)}/trades?trade_volume_in_usd_greater_than=${minUsd}`,
    { ttl: 30, name: "GeckoTerminal" },
  );
  return j.data ?? [];
}

export async function gtTrending(chain: string): Promise<GtPool[]> {
  const net = gtNetwork(chain);
  if (!net) throw new UpstreamError(`GeckoTerminal has no network for ${chainInfo(chain).name} in Tripwire yet`);
  const j = await getJson<{ data?: GtPool[] }>(
    `${env.geckoterminal}/api/v2/networks/${enc(net)}/trending_pools?page=1`,
    {
      ttl: 120,
      name: "GeckoTerminal",
    },
  );
  return j.data ?? [];
}

export const TIMEFRAMES = {
  "15m": { path: "minute", aggregate: 15 },
  "1h": { path: "hour", aggregate: 1 },
  "4h": { path: "hour", aggregate: 4 },
  "1d": { path: "day", aggregate: 1 },
} as const;
export type Timeframe = keyof typeof TIMEFRAMES;

export async function gtOhlcv(chain: string, pool: string, tf: Timeframe): Promise<number[][]> {
  const net = gtNetwork(chain);
  if (!net) throw new UpstreamError(`GeckoTerminal has no network for ${chainInfo(chain).name} in Tripwire yet`);
  const t = TIMEFRAMES[tf];
  const j = await getJson<{ data?: { attributes?: { ohlcv_list?: number[][] } } }>(
    `${env.geckoterminal}/api/v2/networks/${enc(net)}/pools/${enc(pool)}/ohlcv/${t.path}?aggregate=${t.aggregate}&limit=300&currency=usd`,
    { ttl: 60, name: "GeckoTerminal" },
  );
  return j.data?.attributes?.ohlcv_list ?? [];
}

// ---------- Solana RPC (fallback when RugCheck cannot answer) ----------

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const j = await getJson<{ result?: T; error?: { message?: string; code?: number } }>(env.solanaRpc, {
    ttl: 60,
    method: "POST",
    body: { jsonrpc: "2.0", id: 1, method, params },
    key: JSON.stringify([method, params]),
    name: "Solana RPC",
    timeoutMs: 12_000,
  });
  if (j.error)
    throw new UpstreamError(
      j.error.code === 429 ? "The Solana RPC is rate limiting" : `Solana RPC: ${j.error.message ?? "error"}`,
    );
  if (j.result === undefined) throw new UpstreamError("The Solana RPC sent no result");
  return j.result;
}

interface ParsedAccount {
  value?: { data?: { parsed?: { info?: Record<string, unknown> } } } | null;
}

export async function solanaMint(address: string): Promise<SolanaMintFacts> {
  const r = await rpc<ParsedAccount>("getAccountInfo", [address, { encoding: "jsonParsed" }]);
  const info = r.value?.data?.parsed?.info;
  if (!info) throw new UpstreamError("The Solana RPC found no mint account at that address");
  return {
    mintAuthority: (info.mintAuthority as string | null) ?? null,
    freezeAuthority: (info.freezeAuthority as string | null) ?? null,
    supply: num(info.supply),
    decimals: num(info.decimals),
  };
}

export async function solanaHolders(address: string): Promise<RpcHolder[]> {
  const [largest, supply] = await Promise.all([
    rpc<{ value?: { address: string; uiAmount: number | null }[] }>("getTokenLargestAccounts", [address]),
    rpc<{ value?: { uiAmount: number | null } }>("getTokenSupply", [address]),
  ]);
  const total = num(supply.value?.uiAmount);
  const accts = (largest.value ?? []).slice(0, 20);
  if (!total || !accts.length) return [];
  const owners = await rpc<{ value?: ({ data?: { parsed?: { info?: { owner?: string } } } } | null)[] }>(
    "getMultipleAccounts",
    [accts.map((a) => a.address), { encoding: "jsonParsed" }],
  );
  return accts.map((a, i) => ({
    account: a.address,
    owner: owners.value?.[i]?.data?.parsed?.info?.owner ?? null,
    pct: ((num(a.uiAmount) ?? 0) / total) * 100,
  }));
}

/** A wallet's latest signatures. Used for the wallet list when the browser has no RPC of its own. */
export async function solanaSignatures(address: string, limit: number): Promise<{ signature: string; err: unknown }[]> {
  return rpc("getSignaturesForAddress", [address, { limit }]);
}

/** One confirmed transaction. Never changes, so callers can lean on the cache. */
export async function solanaTransaction<T>(signature: string): Promise<T | null> {
  return rpc<T | null>("getTransaction", [
    signature,
    { encoding: "json", maxSupportedTransactionVersion: 0, commitment: "confirmed" },
  ]);
}
