import { LINKS } from "@/lib/chains";
import { count, num, pct } from "@/lib/format";
import type { Engine, GoPlusToken, Holder, MarketFacts, RpcHolder, RugReport, SourceRef } from "@/lib/types";
import { DEAD, EngineBuilder, unavailable } from "./core";

export interface HoldersResult {
  engine: Engine;
  list: Holder[];
  source: SourceRef | null;
}

function rank(e: EngineBuilder, top10: number, top1: number, src: SourceRef, excluded: number) {
  const note = excluded ? ` (${excluded} pool or burn wallet${excluded > 1 ? "s" : ""} left out)` : "";
  if (top10 > 50)
    e.add("bad", `Top 10 wallets hold ${pct(top10)}`, `Over half the supply in ten hands${note}`, src, 40);
  else if (top10 > 30) e.add("warn", `Top 10 wallets hold ${pct(top10)}`, `Concentrated${note}`, src, 18);
  else e.add("good", `Top 10 wallets hold ${pct(top10)}`, `Spread out${note}`, src);
  if (top1 > 20)
    e.add(
      "bad",
      `Largest wallet holds ${pct(top1)}`,
      "One seller can crater it. Could be an exchange: check the address",
      src,
      20,
    );
  else if (top1 > 8)
    e.add("warn", `Largest wallet holds ${pct(top1)}`, "Often an exchange or a team wallet: check the address", src, 8);
}

function poolSet(mf: MarketFacts | null, extra: (string | undefined)[] = [], lower = false): Set<string> {
  const s = new Set<string>();
  const put = (x: string | undefined) => x && s.add(lower ? x.toLowerCase() : x);
  if (mf) put(mf.main.pair);
  for (const x of extra) put(x);
  return s;
}

export function holdersSolana(rug: RugReport, address: string, mf: MarketFacts | null, pairs: string[]): HoldersResult {
  const e = new EngineBuilder("holders");
  const src: SourceRef = { label: "RugCheck", url: LINKS.rug(address) };
  const pools = poolSet(mf, pairs);
  for (const m of rug.markets ?? []) [m.pubkey, m.liquidityA, m.liquidityB].forEach((x) => x && pools.add(x));
  const all = rug.topHolders ?? [];
  const hs = all.filter((h) => !pools.has(String(h.address)) && !pools.has(String(h.owner)));
  if (!hs.length) return { engine: unavailable("holders", "RugCheck returned no holder list"), list: [], source: null };
  const top10 = hs.slice(0, 10).reduce((a, h) => a + (num(h.pct) ?? 0), 0);
  rank(e, top10, num(hs[0].pct) ?? 0, src, all.length - hs.length);
  const ins = hs.filter((h) => h.insider);
  if (ins.length)
    e.add(
      "bad",
      `${ins.length} top holder${ins.length > 1 ? "s are" : " is"} flagged as insiders`,
      `${pct(ins.reduce((a, h) => a + (num(h.pct) ?? 0), 0))} of supply`,
      src,
      20,
    );
  else e.add("good", "No insiders among top holders", "RugCheck insider flag", src);
  const linked = num(rug.graphInsidersDetected);
  if (linked && linked > 0)
    e.add(
      "warn",
      `${linked} linked insider wallets detected`,
      "Wallets funded from the same source, a bundle signal",
      src,
      15,
    );
  const sup = num(rug.token?.supply);
  const cb = num(rug.creatorBalance);
  if (sup && cb !== null) {
    const c = (cb / sup) * 100;
    if (c > 5) e.add("warn", `Creator still holds ${pct(c)}`, `Creator wallet ${rug.creator ?? ""}`, src, 15);
    else e.add("good", `Creator holds ${pct(c, c < 0.01 ? 4 : 2)}`, `Creator wallet ${rug.creator ?? ""}`, src);
  }
  const total = num(rug.totalHolders);
  if (total !== null)
    e.add(total < 500 ? "warn" : "info", `${count(total)} holders`, "RugCheck count", src, total < 500 ? 10 : 0);
  return {
    engine: e.done(),
    list: hs
      .slice(0, 10)
      .map((h) => ({ address: String(h.owner || h.address), pct: num(h.pct) ?? 0, insider: !!h.insider })),
    source: src,
  };
}

/** Solana fallback: largest token accounts from the RPC, with their owners. No insider data. */
export function holdersSolanaRpc(
  list: RpcHolder[],
  address: string,
  mf: MarketFacts | null,
  pairs: string[],
): HoldersResult {
  const e = new EngineBuilder("holders");
  const src: SourceRef = { label: "Solana RPC", url: `https://solscan.io/token/${address}#holders` };
  const pools = poolSet(mf, pairs);
  const hs = list.filter((h) => !pools.has(h.account) && !(h.owner && pools.has(h.owner)));
  if (!hs.length)
    return { engine: unavailable("holders", "The Solana RPC returned no holder list"), list: [], source: null };
  const top10 = hs.slice(0, 10).reduce((a, h) => a + h.pct, 0);
  rank(e, top10, hs[0].pct, src, list.length - hs.length);
  e.add("info", "Not checked: insiders and creator share", "RugCheck did not answer; the RPC only lists balances", src);
  return {
    engine: e.done(),
    list: hs.slice(0, 10).map((h) => ({ address: h.owner ?? h.account, pct: h.pct })),
    source: src,
  };
}

export function holdersEvm(
  gp: GoPlusToken,
  chain: string,
  address: string,
  mf: MarketFacts | null,
  pairs: string[],
): HoldersResult {
  const e = new EngineBuilder("holders");
  const src: SourceRef = { label: "GoPlus", url: LINKS.goplus(chain, address) };
  const pools = poolSet(mf, pairs, true);
  for (const d of gp.dex ?? []) if (d.pair) pools.add(String(d.pair).toLowerCase());
  const all = gp.holders ?? [];
  const hs = all.filter((h) => {
    const a = String(h.address).toLowerCase();
    return !pools.has(a) && !DEAD.has(a) && Number(h.is_locked) !== 1;
  });
  if (!hs.length) return { engine: unavailable("holders", "GoPlus returned no holder list"), list: [], source: null };
  const top10 = hs.slice(0, 10).reduce((a, h) => a + (num(h.percent) ?? 0) * 100, 0);
  rank(e, top10, (num(hs[0].percent) ?? 0) * 100, src, all.length - hs.length);
  const cpRaw = num(gp.creator_percent);
  if (cpRaw !== null) {
    const cp = cpRaw * 100;
    if (cp > 5) e.add("warn", `Creator holds ${pct(cp)}`, `Creator wallet ${gp.creator_address ?? ""}`, src, 15);
    else e.add("good", `Creator holds ${pct(cp, 2)}`, `Creator wallet ${gp.creator_address ?? ""}`, src);
  }
  const op = num(gp.owner_percent);
  if (op !== null && op * 100 > 5)
    e.add("warn", `Owner holds ${pct(op * 100)}`, String(gp.owner_address ?? ""), src, 10);
  const hc = num(gp.holder_count);
  if (hc !== null) e.add(hc < 500 ? "warn" : "info", `${count(hc)} holders`, "GoPlus count", src, hc < 500 ? 10 : 0);
  return {
    engine: e.done(),
    list: hs.slice(0, 10).map((h) => ({
      address: String(h.address),
      pct: (num(h.percent) ?? 0) * 100,
      contract: Number(h.is_contract) === 1,
    })),
    source: src,
  };
}
