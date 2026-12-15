import { httpUrl, num } from "@/lib/format";
import type { DexPair, MarketFacts } from "@/lib/types";

/** Quote tokens that count as real money in a pool: native coins and stablecoins. */
export const REAL_QUOTES = new Set([
  "SOL",
  "WSOL",
  "USDC",
  "USDT",
  "WETH",
  "ETH",
  "USDBC",
  "DAI",
  "CBBTC",
  "WBTC",
  "BTCB",
  "WBNB",
  "BNB",
  "USD1",
  "FDUSD",
  "BUSD",
  "USDE",
  "USDC.E",
  "USDT0",
  "WPOL",
  "POL",
  "WMATIC",
  "MATIC",
  "WAVAX",
  "AVAX",
  "WFTM",
  "FTM",
  "WS",
  "S",
  "WCRO",
  "CRO",
  "WTRX",
  "TRX",
  "TON",
  "SUI",
  "WBERA",
  "BERA",
  "WHYPE",
  "HYPE",
  "WPLS",
  "PLS",
  "WMNT",
  "MNT",
  "WXDAI",
  "XDAI",
  "APE",
  "WAPE",
]);

function sameAddr(a: unknown, b: unknown): boolean {
  return String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();
}

function socialOf(s: { url?: string; type?: string; platform?: string; handle?: string }) {
  const platformRaw = String(s.type ?? s.platform ?? "").toLowerCase();
  const platform = platformRaw === "x" ? "twitter" : platformRaw;
  const h = String(s.url ?? s.handle ?? "").trim();
  let url = /^https?:\/\//i.test(h) ? h : null;
  if (!url && h) {
    const bare = h.replace(/^@/, "");
    if (platform === "twitter") url = `https://x.com/${bare}`;
    else if (platform === "telegram") url = `https://t.me/${bare}`;
    else if (platform === "discord") url = `https://discord.gg/${bare}`;
  }
  return { platform, url: httpUrl(url) };
}

/** Rolls every DexScreener pool of one token into market facts. Null when none trade it. */
export function marketFacts(pairs: DexPair[] | undefined, address: string): MarketFacts | null {
  const mine = (pairs ?? []).filter((p) => sameAddr(p.baseToken?.address, address) && p.pairAddress);
  if (!mine.length) return null;
  mine.sort((a, b) => (num(b.liquidity?.usd) ?? 0) - (num(a.liquidity?.usd) ?? 0));
  const main = mine[0];
  let liq = 0;
  let vol = 0;
  let vol1h = 0;
  let buys = 0;
  let sells = 0;
  let realQ = 0;
  let realLiq = 0;
  let oldest: number | null = null;
  let boosts = 0;
  let hasInfo = false;
  const websites: MarketFacts["websites"] = [];
  const socials: MarketFacts["socials"] = [];
  const seen = new Set<string>();
  for (const p of mine) {
    const L = num(p.liquidity?.usd) ?? 0;
    liq += L;
    vol += num(p.volume?.h24) ?? 0;
    vol1h += num(p.volume?.h1) ?? 0;
    buys += num(p.txns?.h24?.buys) ?? 0;
    sells += num(p.txns?.h24?.sells) ?? 0;
    const q = String(p.quoteToken?.symbol ?? "").toUpperCase();
    const base = num(p.liquidity?.base);
    const px = num(p.priceUsd);
    if (REAL_QUOTES.has(q) && base !== null && px !== null && L > 0) {
      realLiq += L;
      realQ += Math.max(0, L - base * px);
    }
    const c = num(p.pairCreatedAt);
    if (c && (oldest === null || c < oldest)) oldest = c;
    boosts = Math.max(boosts, num(p.boosts?.active) ?? 0);
    if (p.info) {
      hasInfo = true;
      for (const w of p.info.websites ?? []) {
        const u = httpUrl(w.url);
        if (u && !seen.has(u)) {
          seen.add(u);
          websites.push({ label: w.label || "Website", url: u });
        }
      }
      for (const s of p.info.socials ?? []) {
        const o = socialOf(s);
        if (o.url && !seen.has(o.url)) {
          seen.add(o.url);
          socials.push({ platform: o.platform, url: o.url });
        }
      }
    }
  }
  return {
    name: main.baseToken?.name ?? "Unknown",
    symbol: main.baseToken?.symbol ?? "?",
    imageUrl: httpUrl(mine.find((p) => p.info?.imageUrl)?.info?.imageUrl),
    main: {
      pair: String(main.pairAddress),
      dex: main.dexId ?? "unknown",
      base: main.baseToken?.symbol ?? "?",
      quote: main.quoteToken?.symbol ?? "?",
      liquidity: num(main.liquidity?.usd),
    },
    pairCount: mine.length,
    liq,
    vol,
    vol1h,
    buys,
    sells,
    oldest,
    mcap: num(main.marketCap) ?? num(main.fdv),
    price: num(main.priceUsd),
    realShare: realLiq ? realQ / realLiq : null,
    pc1: num(main.priceChange?.h1),
    pc24: num(main.priceChange?.h24),
    websites,
    socials,
    hasInfo,
    boosts,
  };
}
