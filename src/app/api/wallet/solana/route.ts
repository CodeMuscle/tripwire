import { z } from "zod";
import { SOLANA_TX_SHARED, solanaEvents, type SolanaTx } from "@/lib/activity";
import { isSolanaAddress } from "@/lib/chains";
import type { Wallet } from "@/lib/wallets";
import { fail, json, limited, tooMany } from "@/server/api";
import { errText } from "@/server/http";
import { solanaSignatures, solanaTransaction } from "@/server/sources";

const Query = z.object({ address: z.string().refine(isSolanaAddress, "That is not a Solana address") });

/**
 * A Solana wallet's recent token moves, for browsers without their own RPC: the public RPC
 * refuses requests that come straight from a web page. Costs 5 of the per-minute allowance.
 */
export async function GET(req: Request) {
  const wait = limited(req, 5);
  if (wait) return tooMany(wait);
  const parsed = Query.safeParse({ address: new URL(req.url).searchParams.get("address") ?? "" });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Bad request");
  const address = parsed.data.address;
  try {
    const sigs = (await solanaSignatures(address, SOLANA_TX_SHARED)).filter((s) => !s.err).map((s) => s.signature);
    const wallet: Wallet = { chain: "solana", address, label: "", tag: "Other", added: 0 };
    const events: ReturnType<typeof solanaEvents> = [];
    // One at a time with a short gap: the public RPC rate limits bursts of getTransaction.
    for (const [i, sig] of sigs.entries()) {
      if (i) await new Promise((r) => setTimeout(r, 120));
      events.push(...solanaEvents(wallet, sig, await solanaTransaction<SolanaTx>(sig)));
    }
    return json({
      events: events.map((e) => ({
        token: e.token,
        symbol: e.symbol,
        amount: e.amount,
        usd: e.usd,
        side: e.side,
        time: e.time,
        tx: e.tx,
        chain: e.chain,
      })),
    });
  } catch (e) {
    return fail(errText(e), 502);
  }
}
