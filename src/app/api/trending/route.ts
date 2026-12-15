import { z } from "zod";
import { trendRows } from "@/lib/trending";
import { fail, json, limited, tooMany } from "@/server/api";
import { errText } from "@/server/http";
import { gtNetwork, gtTrending } from "@/server/sources";

const Query = z.object({ chain: z.string().regex(/^[a-z0-9-]{2,32}$/, "Unknown chain") });

/** GeckoTerminal's trending pools for one chain, run through the shortlist filters. */
export async function GET(req: Request) {
  const wait = limited(req);
  if (wait) return tooMany(wait);
  const parsed = Query.safeParse({ chain: new URL(req.url).searchParams.get("chain") ?? "" });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Bad request");
  const net = gtNetwork(parsed.data.chain);
  if (!net) return fail("GeckoTerminal has no network for that chain in Tripwire yet", 404);
  try {
    const data = await gtTrending(parsed.data.chain);
    return json({ chain: parsed.data.chain, rows: trendRows(data, net), readAt: Date.now() });
  } catch (e) {
    return fail(`GeckoTerminal trending: ${errText(e)}`, 502);
  }
}
