import { chainInfo, LINKS } from "@/lib/chains";
import type {
  DexPair,
  Engine,
  EngineKey,
  GoPlusToken,
  HoneypotResult,
  Report,
  RpcHolder,
  RugReport,
  SolanaMintFacts,
  SourceStatus,
  Tier,
  WhaleTrade,
} from "@/lib/types";
import { ENGINE_KEYS, WEIGHTS, unavailable } from "./core";
import { holdersEvm, holdersSolana, holdersSolanaRpc, type HoldersResult } from "./holders";
import { liquidity, lockEvm, lockSolana } from "./liquidity";
import { marketFacts } from "./market";
import { narrativeChecks, narrativeEngine, type NarrativeInput } from "./narrative";
import { rugAuthorities, securityEvm, securitySolana, securitySolanaRpc } from "./security";
import { volume } from "./volume";
import { TRADE_FETCH_MIN_USD, whales } from "./whales";

/** Everything the sources answered for one token. A missing field means the source did not answer. */
export interface RawScan {
  chain: string;
  address: string;
  dex?: { pairs: DexPair[] };
  rug?: RugReport;
  gp?: GoPlusToken;
  hp?: HoneypotResult;
  solMint?: SolanaMintFacts;
  solHolders?: RpcHolder[];
  trades?: WhaleTrade[];
  site?: NarrativeInput["site"];
  twins?: NarrativeInput["twins"];
  orders?: NarrativeInput["orders"];
  /** Plain-words reason per source that failed, keyed by source id. */
  errors: Record<string, string>;
  sources: SourceStatus[];
  readAt: number;
}

export function tierOf(score: number): Tier {
  if (score >= 75)
    return { key: "green", label: "Low risk", line: "No major traps found in the data Tripwire can see." };
  if (score >= 50)
    return { key: "amber", label: "Caution", line: "Some warning signs. Size small and plan the exit first." };
  return { key: "red", label: "High risk", line: "Serious red flags. Most traders should skip this one." };
}

export const CRITICAL_CAP = 30;
export const NO_SECURITY_CAP = 74;

export function analyse(raw: RawScan): Report {
  const { chain, address, errors } = raw;
  const ci = chainInfo(chain);
  const mf = raw.dex ? marketFacts(raw.dex.pairs, address) : null;
  const pairs = (raw.dex?.pairs ?? []).map((p) => String(p.pairAddress ?? "")).filter(Boolean);
  const eng = {} as Record<EngineKey, Engine>;
  let holders: HoldersResult | null = null;

  if (chain === "solana") {
    if (raw.rug) eng.security = securitySolana(raw.rug, address);
    else if (raw.solMint)
      eng.security = securitySolanaRpc(raw.solMint, address, errors.rug ?? "RugCheck did not answer");
    else
      eng.security = unavailable(
        "security",
        [errors.rug, errors.rpc].filter(Boolean).join("; ") || "RugCheck did not answer",
      );
    if (raw.rug) holders = holdersSolana(raw.rug, address, mf, pairs);
    else if (raw.solHolders) holders = holdersSolanaRpc(raw.solHolders, address, mf, pairs);
  } else if (!ci.gp) {
    eng.security = unavailable(
      "security",
      `No free security source covers ${ci.name} tokens yet, so honeypot, tax and owner checks were not run`,
    );
  } else if (raw.gp || raw.hp) {
    eng.security = securityEvm(chain, address, raw.gp ?? null, raw.hp ?? null, {
      gp: errors.gp,
      hp: ci.hp ? errors.hp : undefined,
    });
    if (raw.gp) holders = holdersEvm(raw.gp, chain, address, mf, pairs);
  } else {
    eng.security = unavailable(
      "security",
      [errors.gp, errors.hp].filter(Boolean).join("; ") || "GoPlus and honeypot.is did not answer",
    );
  }
  eng.holders =
    holders?.engine ??
    unavailable(
      "holders",
      chain === "solana"
        ? [errors.rug, errors.rpc].filter(Boolean).join("; ") || "No holder list came back"
        : ci.gp
          ? (errors.gp ?? "GoPlus returned no holder list")
          : `No free holder list covers ${ci.name} tokens yet`,
    );

  if (mf) {
    const lock =
      chain === "solana"
        ? raw.rug
          ? lockSolana(raw.rug, address)
          : null
        : raw.gp
          ? lockEvm(raw.gp, chain, address)
          : null;
    eng.liquidity = liquidity(mf, chain, lock);
    eng.volume = volume(mf, chain);
    eng.whales = raw.trades
      ? whales(raw.trades, mf, chain)
      : unavailable("whales", errors.gt ?? `GeckoTerminal has no network for ${ci.name} in Tripwire yet`);
  } else {
    const why = errors.dex ?? `DexScreener has no pools for this token on ${ci.name}`;
    eng.liquidity = unavailable("liquidity", why);
    eng.volume = unavailable("volume", why);
    eng.whales = unavailable("whales", why);
  }

  const narrative = narrativeChecks({
    mf,
    chain,
    address,
    rug: raw.rug ?? null,
    site: raw.site ?? null,
    twins: raw.twins ?? null,
    orders: raw.orders ?? null,
  });
  eng.narrative = narrativeEngine(narrative);

  let w = 0;
  let s = 0;
  for (const k of ENGINE_KEYS)
    if (eng[k].available && eng[k].score !== null) {
      w += WEIGHTS[k];
      s += WEIGHTS[k] * (eng[k].score as number);
    }
  let score = w ? Math.round(s / w) : null;
  // Market data is the floor: without any pool there is nothing to trade, so no score.
  if (!mf) score = null;
  const capped = !!(eng.security.available && eng.security.critical && score !== null);
  if (capped && score !== null) score = Math.min(score, CRITICAL_CAP);
  if (!eng.security.available && score !== null) score = Math.min(score, NO_SECURITY_CAP);
  const coverage = ENGINE_KEYS.filter((k) => eng[k].available).length;
  const tier = score === null ? null : tierOf(score);

  const gate = [];
  if (chain === "solana") {
    const a = raw.rug
      ? rugAuthorities(raw.rug)
      : raw.solMint
        ? { mint: raw.solMint.mintAuthority, freeze: raw.solMint.freezeAuthority }
        : null;
    gate.push({ name: "Mint and freeze revoked", pass: a ? !a.mint && !a.freeze : null });
  } else
    gate.push({
      name: "Verified contract",
      pass: raw.gp?.is_open_source ? String(raw.gp.is_open_source) !== "0" : null,
    });
  gate.push({
    name: "Real liquidity, 40%+ native or stable",
    pass: mf && mf.realShare !== null ? mf.realShare >= 0.4 : null,
  });
  gate.push({ name: "Volume at least half of liquidity", pass: mf ? mf.vol >= mf.liq * 0.5 : null });

  const flat = ENGINE_KEYS.flatMap((k) => (eng[k].available ? eng[k].flags : []));
  const bad = flat.filter((x) => x.tone === "bad").map((x) => x.text);
  const warn = flat.filter((x) => x.tone === "warn").map((x) => x.text);
  let summary: string;
  if (!mf)
    summary = `${errors.dex ?? `DexScreener has no pools for this token on ${ci.name}`}, so there is nothing to score.`;
  else if (!tier) summary = "Not enough data to score.";
  else if (capped)
    summary = `Capped at ${CRITICAL_CAP} because of a critical security flag: ${bad[0]?.toLowerCase() ?? "see security"}.`;
  else if (bad.length) summary = `${tier.line} Biggest issue: ${bad[0].toLowerCase()}.`;
  else if (warn.length) summary = `${tier.line} Main thing to watch: ${warn[0].toLowerCase()}.`;
  else summary = tier.line;
  if (mf && tier && !eng.security.available)
    summary = `Security was not checked, so this can be no better than Caution. ${summary.replace(`${tier.line} `, "")}`;

  return {
    chain,
    chainName: ci.name,
    address,
    market: mf,
    engines: eng,
    score,
    tier,
    capped,
    coverage,
    summary,
    gate,
    holders: holders && holders.list.length && holders.source ? { list: holders.list, source: holders.source } : null,
    whales:
      mf && raw.trades
        ? {
            trades: raw.trades,
            minUsd: TRADE_FETCH_MIN_USD,
            source: { label: "GeckoTerminal", url: LINKS.gecko(chain, mf.main.pair) },
          }
        : null,
    narrative,
    sources: raw.sources,
    readAt: raw.readAt,
  };
}
