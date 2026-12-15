import { z } from "zod";
import { fail, json, limited, tooMany } from "@/server/api";
import { errText } from "@/server/http";
import { gtOhlcv, TIMEFRAMES, type Timeframe } from "@/server/sources";

const Query = z.object({
  chain: z.string().regex(/^[a-z0-9-]{2,32}$/, "Unknown chain"),
  pool: z.string().regex(/^[A-Za-z0-9:_-]{20,120}$/, "That is not a pool address"),
  tf: z.enum(Object.keys(TIMEFRAMES) as [Timeframe, ...Timeframe[]]).default("1h"),
});

/** Candles for the main pool from GeckoTerminal, oldest first, in USD. */
export async function GET(req: Request) {
  const wait = limited(req);
  if (wait) return tooMany(wait);
  const s = new URL(req.url).searchParams;
  const parsed = Query.safeParse({
    chain: s.get("chain") ?? "",
    pool: s.get("pool") ?? "",
    tf: s.get("tf") ?? undefined,
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Bad request");
  try {
    const list = await gtOhlcv(parsed.data.chain, parsed.data.pool, parsed.data.tf);
    const candles = list
      .filter((r) => Array.isArray(r) && r.length >= 6 && r.every((x) => Number.isFinite(x)))
      .map(([time, open, high, low, close, volume]) => ({ time, open, high, low, close, volume }))
      .sort((a, b) => a.time - b.time)
      .filter((c, i, a) => i === 0 || c.time !== a[i - 1].time);
    return json({ candles });
  } catch (e) {
    return fail(`GeckoTerminal candles: ${errText(e)}`, 502);
  }
}
