import { LINKS } from "@/lib/chains";
import { num, pct, short, usd } from "@/lib/format";
import type { Engine, GtTrade, MarketFacts, WhaleTrade } from "@/lib/types";
import { EngineBuilder, unavailable } from "./core";

/** Trades fetched for the table: GeckoTerminal returns up to 300 trades over this size, last 24h. */
export const TRADE_FETCH_MIN_USD = 500;
/** A whale trade, for the score. Fixed so the score does not depend on a browser setting. */
export const WHALE_USD = 2_000;

export function parseTrades(data: GtTrade[] | undefined, now = Date.now()): WhaleTrade[] {
  const out: WhaleTrade[] = [];
  for (const d of data ?? []) {
    const a = d.attributes;
    if (!a || a.is_anomalous) continue;
    const side = a.kind === "buy" ? "buy" : a.kind === "sell" ? "sell" : null;
    const usdV = num(a.volume_in_usd);
    const time = a.block_timestamp ? new Date(a.block_timestamp).getTime() : NaN;
    if (!side || usdV === null || !a.tx_from_address || !a.tx_hash || !Number.isFinite(time)) continue;
    if (now - time > 864e5) continue;
    out.push({ side, usd: usdV, wallet: a.tx_from_address, time, tx: a.tx_hash });
  }
  return out.sort((x, y) => y.time - x.time);
}

export function whales(trades: WhaleTrade[], mf: MarketFacts, chain: string): Engine {
  const src = { label: "GeckoTerminal", url: LINKS.gecko(chain, mf.main.pair) };
  const big = trades.filter((t) => t.usd >= WHALE_USD);
  if (!big.length)
    return unavailable(
      "whales",
      `Checked: no trades of ${usd(WHALE_USD)} or more among the main pool's recent trades (last 24 hours, as many as GeckoTerminal returns), so there is no whale flow to score`,
    );
  const e = new EngineBuilder("whales");
  const buys = big.filter((t) => t.side === "buy");
  const sells = big.filter((t) => t.side === "sell");
  const sum = (a: WhaleTrade[]) => a.reduce((n, t) => n + t.usd, 0);
  const bu = sum(buys);
  const se = sum(sells);
  const net = bu - se;
  e.add(
    "info",
    `${big.length} trades of ${usd(WHALE_USD)}+ in 24h`,
    `${buys.length} buys for ${usd(bu)}, ${sells.length} sells for ${usd(se)}. Main pool only`,
    src,
  );
  if (se > bu * 2 && se >= WHALE_USD * 2)
    e.add("bad", `Whales are selling: net ${usd(net)}`, "Big sells outweigh big buys more than 2 to 1", src, 30);
  else if (se > bu)
    e.add("warn", `Whales lean to selling: net ${usd(net)}`, "More big money leaving than arriving", src, 12);
  else
    e.add("good", `Whales are net buyers: +${usd(net).replace("−", "")}`, "More big money arriving than leaving", src);

  if (se >= 10_000) {
    const by = new Map<string, number>();
    for (const t of sells) by.set(t.wallet, (by.get(t.wallet) ?? 0) + t.usd);
    const [who, amt] = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
    if (amt / se > 0.5)
      e.add(
        "warn",
        `One wallet made ${pct((amt / se) * 100, 0)} of the whale selling`,
        `${short(who)} sold ${usd(amt)}`,
        src,
        10,
      );
  }
  const mainLiq = mf.main.liquidity;
  const biggestSell = sells.reduce((m, t) => Math.max(m, t.usd), 0);
  if (mainLiq && biggestSell > mainLiq * 0.05)
    e.add(
      "warn",
      `A single sell of ${usd(biggestSell)}`,
      `${pct((biggestSell / mainLiq) * 100, 0)} of the main pool's liquidity in one trade`,
      src,
      10,
    );
  const wallets = new Set(big.map((t) => t.wallet)).size;
  e.add(
    "info",
    `${wallets} distinct whale wallet${wallets === 1 ? "" : "s"}`,
    "A wallet splitting orders shows up many times",
    src,
  );
  return e.done();
}
