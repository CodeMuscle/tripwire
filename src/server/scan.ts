import "server-only";
import { chainInfo, detect, isValidChainId } from "@/lib/chains";
import { analyse, type RawScan } from "@/lib/engines/report";
import { marketFacts } from "@/lib/engines/market";
import { parseTrades, TRADE_FETCH_MIN_USD } from "@/lib/engines/whales";
import { num } from "@/lib/format";
import type { DexPair, Report, SourceStatus } from "@/lib/types";
import { errText } from "./http";
import { readSite } from "./site";
import * as src from "./sources";

export interface Candidate {
  chain: string;
  chainName: string;
  address: string;
  name: string;
  symbol: string;
  liq: number;
}

export class ResolveError extends Error {}

function group(pairs: DexPair[], match: (p: DexPair) => boolean, forced: string | null): Candidate[] {
  const seen = new Map<string, Candidate>();
  for (const p of pairs) {
    if (!p.baseToken?.address || !p.chainId || !match(p)) continue;
    if (forced && p.chainId !== forced) continue;
    const k = `${p.chainId}:${p.baseToken.address}`;
    const c = seen.get(k) ?? {
      chain: p.chainId,
      chainName: chainInfo(p.chainId).name,
      address: p.baseToken.address,
      name: p.baseToken.name ?? "Unknown",
      symbol: p.baseToken.symbol ?? "?",
      liq: 0,
    };
    c.liq += num(p.liquidity?.usd) ?? 0;
    seen.set(k, c);
  }
  return [...seen.values()].sort((a, b) => b.liq - a.liq);
}

/**
 * Turns what was pasted into tokens to scan. DexScreener knows which chain(s) a contract
 * trades on, so the chain is detected from it; a ticker can match several tokens.
 */
export async function resolve(input: string, forcedChain: string | null): Promise<Candidate[]> {
  const forced = forcedChain && forcedChain !== "auto" && isValidChainId(forcedChain) ? forcedChain : null;
  const d = detect(input);
  if (d.kind === "address") {
    const pairs = await src.dexTokenPairs(d.q);
    const list = group(pairs, (p) => String(p.baseToken?.address).toLowerCase() === d.q.toLowerCase(), forced);
    if (list.length) return list;
    const chain = forced ?? d.chain;
    if (!chain)
      throw new ResolveError(
        "DexScreener has no pools for this 0x address on any chain. Pick its chain to run the contract checks anyway.",
      );
    return [{ chain, chainName: chainInfo(chain).name, address: d.q, name: "Unknown token", symbol: "?", liq: 0 }];
  }
  if (d.kind === "pair") {
    const pairs = d.chain ? await src.dexPair(d.chain, d.q) : await src.dexSearch(d.q);
    const p =
      pairs.find((x) => String(x.pairAddress).toLowerCase() === d.q.toLowerCase()) ?? (d.chain ? pairs[0] : undefined);
    if (!p?.baseToken?.address || !(p.chainId || d.chain))
      throw new ResolveError("DexScreener has no pool at that link");
    const chain = p.chainId ?? (d.chain as string);
    return [
      {
        chain,
        chainName: chainInfo(chain).name,
        address: p.baseToken.address,
        name: p.baseToken.name ?? "Unknown",
        symbol: p.baseToken.symbol ?? "?",
        liq: num(p.liquidity?.usd) ?? 0,
      },
    ];
  }
  if (d.kind === "ticker") {
    const pairs = await src.dexSearch(d.q);
    const list = group(pairs, (p) => String(p.baseToken?.symbol).toLowerCase() === d.q.toLowerCase(), forced);
    if (!list.length)
      throw new ResolveError(
        `No token with the ticker $${d.q}${forced ? ` on ${chainInfo(forced).name}` : ""} on DexScreener`,
      );
    return list.slice(0, 8);
  }
  throw new ResolveError("That does not look like a contract address, a ticker or a DexScreener link");
}

/** Runs every source that covers the chain, in parallel, and scores what came back. */
export async function scan(chain: string, address: string): Promise<Report> {
  const ci = chainInfo(chain);
  const raw: RawScan = { chain, address, errors: {}, sources: [], readAt: Date.now() };
  const status = (id: string, label: string, state: SourceStatus["state"], detail: string) =>
    raw.sources.push({ id, label, state, detail });
  const run = async <T>(id: string, label: string, p: () => Promise<T>, put: (v: T) => void) => {
    try {
      put(await p());
      status(id, label, "ok", "Answered");
    } catch (e) {
      raw.errors[id] = errText(e);
      status(id, label, "error", raw.errors[id]);
    }
  };

  const jobs: Promise<void>[] = [
    run(
      "dex",
      "DexScreener",
      () => src.dexTokenPairs(address),
      (pairs) => {
        raw.dex = { pairs: pairs.filter((p) => !p.chainId || p.chainId === chain) };
      },
    ),
  ];
  if (chain === "solana")
    jobs.push(
      run(
        "rug",
        "RugCheck",
        () => src.rugReport(address),
        (r) => {
          raw.rug = r;
        },
      ),
    );
  else if (ci.gp) {
    jobs.push(
      run(
        "gp",
        "GoPlus",
        () => src.goplus(chain, address),
        (g) => void (raw.gp = g),
      ),
    );
    if (ci.hp)
      jobs.push(
        run(
          "hp",
          "honeypot.is",
          () => src.honeypot(chain, address),
          (h) => void (raw.hp = h),
        ),
      );
    else status("hp", "honeypot.is", "skipped", `Does not cover ${ci.name}`);
  } else status("security", "Security sources", "skipped", `No free security source covers ${ci.name}`);
  await Promise.all(jobs);

  // Second wave: needs the main pool, or a missing first-wave answer.
  const mf = raw.dex ? marketFacts(raw.dex.pairs, address) : null;
  const wave: Promise<void>[] = [];
  if (chain === "solana" && !raw.rug) {
    wave.push(
      run(
        "rpc",
        "Solana RPC",
        () => src.solanaMint(address),
        (m) => void (raw.solMint = m),
      ),
    );
    wave.push(
      (async () => {
        try {
          raw.solHolders = await src.solanaHolders(address);
        } catch (e) {
          raw.errors.rpc = raw.errors.rpc ?? errText(e);
        }
      })(),
    );
  }
  if (mf) {
    if (src.gtNetwork(chain))
      wave.push(
        run(
          "gt",
          "GeckoTerminal",
          () => src.gtTrades(chain, mf.main.pair, TRADE_FETCH_MIN_USD),
          (t) => {
            raw.trades = parseTrades(t, raw.readAt);
          },
        ),
      );
    else {
      raw.errors.gt = `GeckoTerminal has no network for ${ci.name} in Tripwire yet`;
      status("gt", "GeckoTerminal", "skipped", raw.errors.gt);
    }
    wave.push(
      src.dexSearch(mf.symbol).then(
        (pairs) => void (raw.twins = { pairs }),
        (e) => void (raw.twins = { err: `DexScreener search: ${errText(e)}` }),
      ),
    );
    wave.push(
      src.dexOrders(chain, address).then(
        (list) => void (raw.orders = { list }),
        (e) => void (raw.orders = { err: errText(e) }),
      ),
    );
    if (mf.websites[0]) wave.push(readSite(mf.websites[0].url).then((s) => void (raw.site = s)));
  }
  await Promise.all(wave);
  return analyse(raw);
}
