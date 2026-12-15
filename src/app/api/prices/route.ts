import { z } from "zod";
import { num } from "@/lib/format";
import { normAddr } from "@/lib/chains";
import { fail, json, limited, tooMany } from "@/server/api";
import { errText } from "@/server/http";
import { dexPrices } from "@/server/sources";

const Query = z.object({
  chain: z.string().regex(/^[a-z0-9-]{2,32}$/, "Unknown chain"),
  tokens: z
    .array(z.string().regex(/^[A-Za-z0-9:_-]{20,120}$/))
    .min(1)
    .max(90),
});

/** USD prices and symbols for tokens your wallets moved, from DexScreener (deepest pool wins). */
export async function GET(req: Request) {
  const wait = limited(req);
  if (wait) return tooMany(wait);
  const s = new URL(req.url).searchParams;
  const parsed = Query.safeParse({
    chain: s.get("chain") ?? "",
    tokens: (s.get("tokens") ?? "").split(",").filter(Boolean),
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Bad request");
  try {
    const pairs = await dexPrices(parsed.data.chain, [...new Set(parsed.data.tokens)]);
    const out: Record<string, { symbol: string; price: number | null; liq: number }> = {};
    for (const p of pairs) {
      if (!p.baseToken?.address) continue;
      const k = normAddr(parsed.data.chain, p.baseToken.address);
      const liq = num(p.liquidity?.usd) ?? 0;
      if (!out[k] || out[k].liq < liq) out[k] = { symbol: p.baseToken.symbol ?? "?", price: num(p.priceUsd), liq };
    }
    return json({ prices: out });
  } catch (e) {
    return fail(`DexScreener prices: ${errText(e)}`, 502);
  }
}
