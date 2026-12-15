import { describe, expect, it } from "vitest";
import { analyse, CRITICAL_CAP, NO_SECURITY_CAP, tierOf, type RawScan } from "@/lib/engines/report";
import { parseTrades, WHALE_USD } from "@/lib/engines/whales";
import type { DexPair, GoPlusToken, GtTrade, HoneypotResult, RugReport } from "@/lib/types";
import dexBonk from "../fixtures/dex-bonk.json";
import dexBrett from "../fixtures/dex-brett.json";
import gpBrett from "../fixtures/gp-brett.json";
import gtTrades from "../fixtures/gt-trades.json";
import hpBrett from "../fixtures/hp-brett.json";
import rugBonk from "../fixtures/rug-bonk.json";
import searchBrett from "../fixtures/search-brett.json";

// Fixtures are real responses captured from the sources and trimmed. They exist for tests only.
const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const BRETT = "0x532f27101965dd16442E59d40670FaF5eBB142E4";
const gp = Object.values((gpBrett as { result: Record<string, GoPlusToken> }).result)[0];
const READ_AT = Date.parse("2026-12-15T21:10:00Z");

function bonk(over: Partial<RawScan> = {}): RawScan {
  return {
    chain: "solana",
    address: BONK,
    dex: { pairs: (dexBonk as { pairs: DexPair[] }).pairs },
    rug: rugBonk as RugReport,
    errors: {},
    sources: [],
    readAt: READ_AT,
    ...over,
  };
}

function brett(over: Partial<RawScan> = {}): RawScan {
  return {
    chain: "base",
    address: BRETT,
    dex: { pairs: (dexBrett as { pairs: DexPair[] }).pairs },
    gp,
    hp: hpBrett as HoneypotResult,
    twins: { pairs: (searchBrett as { pairs: DexPair[] }).pairs },
    errors: {},
    sources: [],
    readAt: READ_AT,
    ...over,
  };
}

describe("analyse", () => {
  it("scores a Solana token from DexScreener and RugCheck", () => {
    const r = analyse(bonk());
    expect(r.market?.symbol.toLowerCase()).toBe("bonk");
    expect(r.engines.security.available).toBe(true);
    expect(r.engines.liquidity.available).toBe(true);
    expect(r.engines.holders.available).toBe(true);
    expect(r.score).not.toBeNull();
    expect(r.score!).toBeGreaterThanOrEqual(0);
    expect(r.score!).toBeLessThanOrEqual(100);
    expect(r.tier?.label).toBe(tierOf(r.score!).label);
    expect(r.engines.security.flags.some((f) => f.text === "Mint authority revoked")).toBe(true);
  });

  it("scores an EVM token from GoPlus and honeypot.is", () => {
    const r = analyse(brett());
    expect(r.engines.security.available).toBe(true);
    expect(r.engines.security.flags.some((f) => /simulation passed/i.test(f.text))).toBe(true);
    expect(r.gate.find((g) => g.name === "Verified contract")?.pass).toBe(true);
    expect(r.holders?.list.length).toBeGreaterThan(0);
  });

  it("never scores without a market, and says so", () => {
    const r = analyse(bonk({ dex: undefined, errors: { dex: "DexScreener could not be reached" } }));
    expect(r.score).toBeNull();
    expect(r.tier).toBeNull();
    expect(r.engines.liquidity.available).toBe(false);
    expect(r.engines.liquidity.score).toBeNull();
    expect(r.summary).toMatch(/nothing to score/i);
  });

  it("caps the score when no security source answered", () => {
    const r = analyse(
      brett({
        gp: undefined,
        hp: undefined,
        errors: { gp: "GoPlus could not be reached", hp: "honeypot.is could not be reached" },
      }),
    );
    expect(r.engines.security.available).toBe(false);
    expect(r.score!).toBeLessThanOrEqual(NO_SECURITY_CAP);
  });

  it("caps the score on a critical security flag", () => {
    const honeypot = {
      ...(hpBrett as HoneypotResult),
      honeypotResult: { isHoneypot: true },
      simulationSuccess: true,
    } as HoneypotResult;
    const r = analyse(brett({ hp: honeypot, gp: { ...gp, is_honeypot: "1" } }));
    expect(r.engines.security.critical).toBe(true);
    expect(r.score!).toBeLessThanOrEqual(CRITICAL_CAP);
    expect(r.capped).toBe(true);
    expect(r.tier?.key).toBe("red");
  });

  it("leaves unavailable engines out of the weighted average instead of scoring them 0", () => {
    const full = analyse(brett());
    const noNarrative = analyse(brett({ twins: { err: "DexScreener search failed" }, site: null }));
    const scored = Object.values(noNarrative.engines).filter((e) => e.available).length;
    expect(noNarrative.coverage).toBe(scored);
    expect(noNarrative.score).not.toBeNull();
    expect(full.score).not.toBeNull();
  });

  it("never invents a number for a check that did not run", () => {
    const r = analyse(
      bonk({
        rug: undefined,
        errors: { rug: "RugCheck could not be reached", rpc: "Solana RPC could not be reached" },
      }),
    );
    expect(r.engines.security.available).toBe(false);
    expect(r.engines.security.note).toMatch(/could not be reached/);
    expect(r.engines.holders.score).toBeNull();
    expect(r.holders).toBeNull();
  });
});

describe("copy check", () => {
  it("does not call the original a copy because a newer namesake is bigger", () => {
    const mine = (dexBonk as { pairs: DexPair[] }).pairs;
    const newer: DexPair = {
      ...mine[0],
      pairAddress: "NewerPool1111111111111111111111111111111111",
      baseToken: { ...mine[0].baseToken!, address: "BonkCopy11111111111111111111111111111111111" },
      liquidity: { usd: 50_000_000 },
      pairCreatedAt: READ_AT - 864e5 * 10,
    };
    const r = analyse(bonk({ twins: { pairs: [...mine, newer] } }));
    expect(r.narrative.checks.find((c) => c.key === "copy")?.state).toBe("pass");
  });

  it("flags a token when an older namesake with real liquidity exists", () => {
    const mine = (dexBonk as { pairs: DexPair[] }).pairs.map((p) => ({ ...p, pairCreatedAt: READ_AT - 864e5 }));
    const older: DexPair = {
      ...mine[0],
      pairAddress: "OlderPool1111111111111111111111111111111111",
      baseToken: { ...mine[0].baseToken!, address: "BonkOrig11111111111111111111111111111111111" },
      liquidity: { usd: 5_000_000 },
      pairCreatedAt: READ_AT - 864e5 * 400,
    };
    const r = analyse(bonk({ dex: { pairs: mine }, twins: { pairs: [...mine, older] } }));
    const c = r.narrative.checks.find((x) => x.key === "copy");
    expect(c?.state).toBe("warn");
    expect(c?.evidence).toMatch(/days earlier/);
  });
});

describe("whale trades", () => {
  it("parses GeckoTerminal trades and drops ones older than a day", () => {
    const data = (gtTrades as { data: GtTrade[] }).data;
    const now = Date.parse(data[0].attributes!.block_timestamp!) + 60_000;
    const trades = parseTrades(data, now);
    expect(trades.length).toBeGreaterThan(0);
    for (const t of trades) {
      expect(["buy", "sell"]).toContain(t.side);
      expect(t.usd).toBeGreaterThan(0);
    }
    expect(parseTrades(data, now + 864e5 * 3)).toEqual([]);
  });

  it("scores whale flow only from trades over the fixed threshold", () => {
    const t = (side: "buy" | "sell", usd: number, i: number) => ({
      side,
      usd,
      wallet: `w${i}`,
      time: READ_AT - i * 1000,
      tx: `t${i}`,
    });
    const small = analyse(bonk({ trades: [t("buy", WHALE_USD - 1, 1)] }));
    expect(small.engines.whales.available).toBe(false);
    expect(small.engines.whales.note).toMatch(/^Checked/);
    const big = analyse(bonk({ trades: [t("buy", 50_000, 1), t("buy", 20_000, 2), t("sell", 5_000, 3)] }));
    expect(big.engines.whales.available).toBe(true);
    expect(big.whales?.trades.length).toBe(3);
  });
});
