import { LINKS } from "@/lib/chains";
import { num, pct, usd } from "@/lib/format";
import type { Engine, GoPlusToken, MarketFacts, RugReport, SourceRef } from "@/lib/types";
import { DEAD, EngineBuilder } from "./core";

export interface LockInfo {
  pct: number | null;
  why: string;
  source: SourceRef;
}

export function lockSolana(rug: RugReport, address: string): LockInfo {
  const source = { label: "RugCheck", url: LINKS.rug(address) };
  const m = (rug.markets ?? []).filter((x) => x.lp);
  if (!m.length) return { pct: null, why: "RugCheck listed no pools", source };
  let w = 0;
  let s = 0;
  for (const x of m) {
    const v = (num(x.lp?.quoteUSD) ?? 0) + (num(x.lp?.baseUSD) ?? 0);
    w += v;
    s += v * (num(x.lp?.lpLockedPct) ?? 0);
  }
  return { pct: w ? s / w : null, why: `Value-weighted across ${m.length} pools (RugCheck)`, source };
}

export function lockEvm(gp: GoPlusToken, chain: string, address: string): LockInfo {
  const source = { label: "GoPlus", url: LINKS.goplus(chain, address) };
  const l = gp.lp_holders;
  if (!l?.length) return { pct: null, why: "GoPlus listed no LP holders", source };
  let p = 0;
  for (const h of l)
    if (Number(h.is_locked) === 1 || DEAD.has(String(h.address).toLowerCase())) p += (num(h.percent) ?? 0) * 100;
  return { pct: p, why: `Top ${l.length} LP holders by GoPlus`, source };
}

export function liquidity(mf: MarketFacts, chain: string, lock: LockInfo | null): Engine {
  const e = new EngineBuilder("liquidity");
  const src = { label: "DexScreener", url: LINKS.dex(chain, mf.main.pair) };
  e.add(
    "info",
    `Total liquidity ${usd(mf.liq)} across ${mf.pairCount} pool${mf.pairCount > 1 ? "s" : ""}`,
    `Deepest pool: ${mf.main.dex}, ${mf.main.base}/${mf.main.quote}, ${usd(mf.main.liquidity)}`,
    src,
  );
  if (mf.liq < 10_000)
    e.add("bad", "Very thin liquidity", `${usd(mf.liq)} total. A small sell moves price hard`, src, 40);
  else if (mf.liq < 50_000) e.add("warn", "Thin liquidity", `${usd(mf.liq)} total, under $50K`, src, 15);
  if (mf.mcap) {
    const r = (mf.liq / mf.mcap) * 100;
    if (r < 1)
      e.add("bad", `Liquidity is ${pct(r, 2)} of market cap`, "Under 1%: the market cap is mostly on paper", src, 30);
    else if (r < 3) e.add("warn", `Liquidity is ${pct(r)} of market cap`, "Under 3% is shallow for exits", src, 12);
    else e.add("good", `Liquidity is ${pct(r)} of market cap`, "Healthy depth for the size", src);
  } else e.add("info", "Not checked: liquidity against market cap", "DexScreener gave no market cap", src);
  if (mf.realShare !== null) {
    const s = mf.realShare * 100;
    if (s < 40)
      e.add(
        "warn",
        `Only ${pct(s, 0)} of pool value is native coin or stablecoins`,
        "Under 40% is mirage liquidity: the pools mostly hold the token itself",
        src,
        20,
      );
    else e.add("good", `${pct(s, 0)} of pool value is native coin or stablecoins`, "Above the 40% mirage line", src);
  }
  if (lock) {
    if (lock.pct === null) e.add("info", "LP lock status not checked", lock.why, lock.source);
    else if (lock.pct >= 90) e.add("good", `${pct(lock.pct, 0)} of LP locked or burned`, lock.why, lock.source);
    else if (lock.pct >= 50) e.add("info", `${pct(lock.pct, 0)} of LP locked or burned`, lock.why, lock.source);
    else
      e.add(
        "warn",
        `Only ${pct(lock.pct, 0)} of LP locked or burned`,
        `${lock.why}. Concentrated-liquidity pools usually cannot be locked, so this is common on bigger tokens`,
        lock.source,
        10,
      );
  } else e.add("info", "LP lock status not checked", "No lock source covers this chain", src);
  return e.done();
}
