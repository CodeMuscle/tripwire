import { z } from "zod";
import { fail, json, limited, tooMany } from "@/server/api";
import { errText } from "@/server/http";
import { resolve, ResolveError } from "@/server/scan";

const Query = z.object({
  q: z.string().trim().min(1, "Paste a contract address, a ticker or a DexScreener link").max(200),
  chain: z
    .string()
    .regex(/^[a-z0-9-]{2,32}$/)
    .nullable(),
});

/** What was pasted, turned into one or more tokens to scan. */
export async function GET(req: Request) {
  const wait = limited(req);
  if (wait) return tooMany(wait);
  const u = new URL(req.url);
  const parsed = Query.safeParse({ q: u.searchParams.get("q") ?? "", chain: u.searchParams.get("chain") || null });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Bad request");
  try {
    return json({ candidates: await resolve(parsed.data.q, parsed.data.chain) });
  } catch (e) {
    if (e instanceof ResolveError) return fail(e.message, 404);
    return fail(`Could not look the token up: ${errText(e)}`, 502);
  }
}
