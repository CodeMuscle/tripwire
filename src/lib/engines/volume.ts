import { LINKS } from "@/lib/chains";
import { count, pct, usd } from "@/lib/format";
import type { Engine, MarketFacts } from "@/lib/types";
import { EngineBuilder } from "./core";

export function volume(mf: MarketFacts, chain: string): Engine {
  const e = new EngineBuilder("volume");
  const src = { label: "DexScreener", url: LINKS.dex(chain, mf.main.pair) };
  const tx = mf.buys + mf.sells;
  e.add(
    "info",
    `24h volume ${usd(mf.vol)} over ${count(tx)} trades`,
    `${count(mf.buys)} buys, ${count(mf.sells)} sells`,
    src,
  );
  const vl = mf.liq ? mf.vol / mf.liq : 0;
  if (vl < 0.5)
    e.add(
      "warn",
      `Volume is ${vl.toFixed(2)}x liquidity`,
      "Daily volume under half of liquidity: little real trading",
      src,
      20,
    );
  else if (vl > 15)
    e.add(
      "warn",
      `Volume is ${vl.toFixed(1)}x liquidity`,
      "Very high turnover for the pool size. Can mean wash trading",
      src,
      15,
    );
  else e.add("good", `Volume is ${vl.toFixed(1)}x liquidity`, "Active without looking churned", src);
  if (mf.mcap) {
    const vm = (mf.vol / mf.mcap) * 100;
    if (vm < 1) e.add("warn", `Volume is ${pct(vm, 2)} of market cap`, "Under 1% a meme is usually dead", src, 20);
    else e.add("good", `Volume is ${pct(vm)} of market cap`, "Above the 1% line", src);
  }
  if (tx < 200) e.add("warn", `Only ${count(tx)} trades in 24h`, "Under 200 trades a day", src, 12);
  if (mf.buys && mf.sells > mf.buys * 2)
    e.add("warn", `Sells outnumber buys ${(mf.sells / mf.buys).toFixed(1)} to 1`, "People are leaving", src, 10);
  if (mf.vol > 0 && mf.vol1h / mf.vol > 0.4)
    e.add(
      "warn",
      `${pct((mf.vol1h / mf.vol) * 100, 0)} of the day's volume came in the last hour`,
      "Spike-and-die shape: someone may be steering the chart",
      src,
      10,
    );
  if (mf.pc1 !== null && mf.pc24 !== null && mf.pc1 > 0 && mf.pc24 < 0)
    e.add(
      "info",
      `Up ${pct(mf.pc1)} on 1h, down ${pct(Math.abs(mf.pc24))} on 24h`,
      "Can be a turn from a bottom, or a dead-cat bounce",
      src,
    );
  return e.done();
}
