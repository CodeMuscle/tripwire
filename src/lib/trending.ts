import { num } from "@/lib/format";
import type { GtPool } from "@/lib/types";

export interface TrendRow {
  pool: string;
  name: string;
  token: string;
  liq: number | null;
  mcap: number | null;
  vol: number | null;
  tx: number | null;
  ageHours: number | null;
  h1: number | null;
  h24: number | null;
  /** Filters this pool fails; empty when it passes all of them. */
  fails: string[];
}

/** The shortlist filters. A value the source left out fails its filter rather than passing it. */
export const FILTERS = {
  minLiq: 20_000,
  minMcap: 50_000,
  minAgeHours: 24,
  maxAgeHours: 1_460,
  minTx: 200,
  minVol: 50_000,
};

export function trendRows(data: GtPool[], network: string, now = Date.now()): TrendRow[] {
  return data
    .map((d) => {
      const a = d.attributes ?? {};
      const baseId = String(d.relationships?.base_token?.data?.id ?? "");
      const token = baseId.startsWith(`${network}_`)
        ? baseId.slice(network.length + 1)
        : baseId.slice(baseId.indexOf("_") + 1);
      const t = a.transactions?.h24;
      const tx = t ? (num(t.buys) ?? 0) + (num(t.sells) ?? 0) : null;
      const created = a.pool_created_at ? new Date(a.pool_created_at).getTime() : NaN;
      const ageHours = Number.isFinite(created) ? (now - created) / 36e5 : null;
      const r: TrendRow = {
        pool: String(a.address ?? ""),
        name: String(a.name ?? "Unnamed pool"),
        token,
        liq: num(a.reserve_in_usd),
        mcap: num(a.market_cap_usd) ?? num(a.fdv_usd),
        vol: num(a.volume_usd?.h24),
        tx,
        ageHours,
        h1: num(a.price_change_percentage?.h1),
        h24: num(a.price_change_percentage?.h24),
        fails: [],
      };
      const f = FILTERS;
      if (r.liq === null || r.liq < f.minLiq) r.fails.push("liquidity");
      if (r.mcap === null || r.mcap < f.minMcap) r.fails.push("market cap");
      if (r.ageHours === null || r.ageHours < f.minAgeHours || r.ageHours > f.maxAgeHours) r.fails.push("age");
      if (r.tx === null || r.tx < f.minTx) r.fails.push("trades");
      if (r.vol === null || r.vol < f.minVol) r.fails.push("volume");
      return r;
    })
    .filter((r) => r.token && r.pool);
}
