import { describe, expect, it } from "vitest";
import { blockscoutEvents, solanaEvents, type BlockscoutTransfer, type SolanaTx } from "@/lib/activity";
import { isAnthropicKey, parseAi } from "@/lib/ai";
import { chainInfo, detect, EXPLORER, normAddr } from "@/lib/chains";
import { pct, price, usd } from "@/lib/format";
import { FILTERS, trendRows } from "@/lib/trending";
import type { GtPool } from "@/lib/types";
import {
  addWallet,
  convergence,
  exportWallets,
  findWallet,
  importWallets,
  type Wallet,
  type WalletEvent,
} from "@/lib/wallets";
import gtTrend from "../fixtures/gt-trend.json";

const SOL = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const EVM = "0x532f27101965dd16442E59d40670FaF5eBB142E4";
const W1 = "3B7XAQrLoEMDEGvX8569F9GRb9PcXXocJmj5wvhhei9z";
const W2 = "8Mm46CsqxiyAputDUp2cXHg41HE3BfynTeMBDwzrMZQH";

describe("detect", () => {
  it("reads contracts, links and tickers", () => {
    expect(detect(SOL)).toEqual({ kind: "address", chain: "solana", q: SOL });
    expect(detect(EVM)).toEqual({ kind: "address", chain: null, q: EVM });
    expect(detect(`https://dexscreener.com/base/${EVM}`)).toEqual({ kind: "pair", chain: "base", q: EVM });
    expect(detect("https://www.geckoterminal.com/eth/pools/0xabc0000000000000000000000000000000000001").chain).toBe(
      "ethereum",
    );
    expect(detect("$BRETT")).toEqual({ kind: "ticker", chain: null, q: "BRETT" });
    expect(detect("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t").chain).toBe("tron");
    expect(detect("not a token!").kind).toBe("unknown");
    expect(detect("").kind).toBe("unknown");
  });

  it("names chains it has never seen instead of failing", () => {
    expect(chainInfo("somenewchain").name).toBe("Somenewchain");
    expect(normAddr("base", EVM)).toBe(EVM.toLowerCase());
    expect(normAddr("solana", SOL)).toBe(SOL);
    expect(EXPLORER.address("solana", SOL)).toContain("solscan.io");
  });
});

describe("format", () => {
  it("prints n/a for missing values rather than a number", () => {
    expect(usd(null)).toBe("n/a");
    expect(pct(undefined)).toBe("n/a");
    expect(price(null)).toBe("n/a");
    expect(usd(1_234_567)).toBe("$1.23M");
  });
});

describe("trending", () => {
  const data = (gtTrend as { data: GtPool[] }).data;
  const now = Date.parse("2026-12-15T21:10:00Z");

  it("runs real GeckoTerminal pools through the filters", () => {
    const rows = trendRows(data, "solana", now);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      const passes = !r.fails.length;
      if (passes) {
        expect(r.liq!).toBeGreaterThanOrEqual(FILTERS.minLiq);
        expect(r.vol!).toBeGreaterThanOrEqual(FILTERS.minVol);
      }
      expect(r.token).not.toContain("solana_");
    }
  });

  it("fails a filter when the source left the value out", () => {
    const pool: GtPool = {
      attributes: { address: "pool1", name: "X / SOL" },
      relationships: { base_token: { data: { id: "solana_Mint1" } } },
    };
    const [r] = trendRows([pool], "solana", now);
    expect(r.fails).toEqual(["liquidity", "market cap", "age", "trades", "volume"]);
    expect(r.liq).toBeNull();
  });
});

describe("wallets", () => {
  it("adds, rejects duplicates and bad addresses", () => {
    const a = addWallet([], { address: W1, label: "Alpha", tag: "KOL" }, 1);
    expect(a.ok && a.wallet.chain).toBe("solana");
    if (!a.ok) throw new Error();
    expect(addWallet(a.list, { address: W1 }).ok).toBe(false);
    expect(addWallet(a.list, { address: "hello" }).ok).toBe(false);
    const e = addWallet(a.list, { address: EVM, chain: "base" });
    expect(e.ok && e.wallet.chain).toBe("base");
  });

  it("matches an EVM wallet on any EVM chain", () => {
    const r = addWallet([], { address: EVM, chain: "base" });
    if (!r.ok) throw new Error();
    expect(findWallet(r.list, "ethereum", EVM.toLowerCase())).toBeDefined();
    expect(findWallet(r.list, "solana", EVM)).toBeUndefined();
  });

  it("round-trips through export and import, and reads CSV", () => {
    const a = addWallet([], { address: W1, label: "Alpha", tag: "KOL" }, 1);
    if (!a.ok) throw new Error();
    const back = importWallets([], exportWallets(a.list), 2);
    expect(back.added).toBe(1);
    expect(back.list[0]).toMatchObject({ address: W1, label: "Alpha", tag: "KOL", chain: "solana" });
    const csv = importWallets(back.list, `${W2}, Beta, Whale\n${W1}, dup\nnope, bad`, 3);
    expect(csv.added).toBe(1);
    expect(csv.skipped.map((s) => s.reason)).toEqual([
      "Already on your list",
      "That is not a Solana or EVM (0x) wallet address",
    ]);
    expect(csv.list.find((w) => w.address === W2)?.tag).toBe("Whale");
  });

  it("flags a coin when two or more of your wallets bought it", () => {
    const w = (address: string): Wallet => ({
      chain: "solana",
      address,
      label: address.slice(0, 4),
      tag: "Whale",
      added: 0,
    });
    const ev = (wallet: Wallet, token: string, side: WalletEvent["side"], time: number): WalletEvent => ({
      wallet,
      chain: "solana",
      token,
      amount: 1,
      usd: 100,
      side,
      time,
      tx: `${wallet.address}${time}`,
    });
    const a = w(W1);
    const b = w(W2);
    const c = convergence([
      ev(a, "T1", "buy", 1),
      ev(a, "T1", "buy", 2),
      ev(b, "T1", "buy", 3),
      ev(a, "T2", "buy", 4),
      ev(b, "T2", "in", 5),
    ]);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ token: "T1", usd: 300, last: 3 });
    expect(c[0].wallets).toHaveLength(2);
  });
});

describe("activity parsers", () => {
  const wallet: Wallet = { chain: "solana", address: W1, label: "A", tag: "Whale", added: 0 };

  it("reads a Solana swap paid in SOL as a buy", () => {
    const tx: SolanaTx = {
      blockTime: 1_797_000_000,
      meta: {
        err: null,
        preBalances: [5e9],
        postBalances: [4e9],
        preTokenBalances: [],
        postTokenBalances: [{ owner: W1, mint: SOL, uiTokenAmount: { uiAmount: 1000 } }],
      },
      transaction: { message: { accountKeys: [W1] } },
    };
    const [e] = solanaEvents(wallet, "sig1", tx);
    expect(e).toMatchObject({ token: SOL, side: "buy", amount: 1000, time: 1_797_000_000_000, usd: null });
  });

  it("reads a plain Solana token receipt as received, and skips failed transactions", () => {
    const tx: SolanaTx = {
      blockTime: 1,
      meta: {
        err: null,
        preBalances: [5e9],
        postBalances: [5e9],
        postTokenBalances: [{ owner: W1, mint: SOL, uiTokenAmount: { uiAmount: 5 } }],
      },
      transaction: { message: { accountKeys: [{ pubkey: W1 }] } },
    };
    expect(solanaEvents(wallet, "s", tx)[0].side).toBe("in");
    expect(solanaEvents(wallet, "s", { ...tx, meta: { ...tx.meta, err: { InstructionError: [0, "x"] } } })).toEqual([]);
  });

  it("reads Blockscout transfers, counts native-coin swaps as buys and drops scam tokens", () => {
    const evm: Wallet = { chain: "base", address: EVM, label: "E", tag: "KOL", added: 0 };
    const me = { hash: EVM };
    const pool = { hash: "0x00000000000000000000000000000000000000aa" };
    const items: BlockscoutTransfer[] = [
      {
        timestamp: "2026-12-15T10:00:00Z",
        transaction_hash: "0xT1",
        from: pool,
        to: me,
        total: { value: "2000000000000000000", decimals: "18" },
        token: { address_hash: "0xTOKEN", symbol: "MEME", exchange_rate: "0.5" },
      },
      {
        timestamp: "2026-12-15T11:00:00Z",
        transaction_hash: "0xT2",
        from: pool,
        to: me,
        total: { value: "1000000", decimals: "6" },
        token: { address_hash: "0xOTHER", symbol: "OTHER", exchange_rate: null },
      },
      {
        timestamp: "2026-12-15T12:00:00Z",
        transaction_hash: "0xT3",
        from: pool,
        to: me,
        total: { value: "1", decimals: "0" },
        token: { address_hash: "0xSCAM", symbol: "FREE", reputation: "scam" },
      },
    ];
    const ev = blockscoutEvents(evm, items, new Set(["0xt1"]));
    expect(ev.find((e) => e.token === "0xtoken")).toMatchObject({ side: "buy", amount: 2, usd: 1, symbol: "MEME" });
    expect(ev.find((e) => e.token === "0xother")).toMatchObject({ side: "in", usd: null });
    expect(ev.find((e) => e.token === "0xscam")).toBeUndefined();
  });
});

describe("AI read parsing", () => {
  it("reads the last JSON block and clamps values", () => {
    const text =
      'Some notes.\n```json\n{"score": 140, "verdict": "Real product", "has_product": "YES", "originality": "copy", "green_flags": ["a"], "red_flags": [], "evidence": [{"claim": "Docs exist", "url": "https://example.org/docs"}, {"claim": "bad", "url": "javascript:alert(1)"}]}\n```';
    const v = parseAi(text)!;
    expect(v.score).toBe(100);
    expect(v.hasProduct).toBe("yes");
    expect(v.originality).toBe("copy");
    expect(v.evidence[0].url).toBe("https://example.org/docs");
    expect(v.evidence[1].url).toBeNull();
  });

  it("returns null for an answer in another shape", () => {
    expect(parseAi("I could not find anything.")).toBeNull();
    expect(parseAi("```json\n[1,2]\n```")).toBeNull();
  });

  it("checks the key shape before anything is sent", () => {
    expect(isAnthropicKey("sk-ant-api03-abcdefghijklmnopqrstuvwxyz")).toBe(true);
    expect(isAnthropicKey("sk-proj-123")).toBe(false);
  });
});
