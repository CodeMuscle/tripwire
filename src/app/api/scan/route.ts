import { z } from "zod";
import { fail, json, limited, tooMany } from "@/server/api";
import { errText } from "@/server/http";
import { scan } from "@/server/scan";

const Query = z.object({
  chain: z.string().regex(/^[a-z0-9-]{2,32}$/, "Unknown chain"),
  address: z.string().regex(/^[A-Za-z0-9:_-]{20,120}$/, "That is not a token address"),
});

/** The full report for one token: six engines, holders, whale trades and narrative checks. */
export async function GET(req: Request) {
  const wait = limited(req, 2);
  if (wait) return tooMany(wait);
  const u = new URL(req.url);
  const parsed = Query.safeParse({
    chain: u.searchParams.get("chain") ?? "",
    address: u.searchParams.get("address") ?? "",
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Bad request");
  try {
    return json(await scan(parsed.data.chain, parsed.data.address));
  } catch (e) {
    return fail(`The scan failed: ${errText(e)}`, 502);
  }
}
