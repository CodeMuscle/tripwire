/**
 * Shapes of the free sources, as far as Tripwire reads them. Every field is optional:
 * the engines treat a missing field as "not checked", never as zero.
 */

export interface DexPair {
  chainId?: string;
  dexId?: string;
  url?: string;
  pairAddress?: string;
  labels?: string[];
  baseToken?: { address?: string; name?: string; symbol?: string };
  quoteToken?: { address?: string; name?: string; symbol?: string };
  priceUsd?: string;
  txns?: Record<string, { buys?: number; sells?: number }>;
  volume?: Record<string, number>;
  priceChange?: Record<string, number>;
  liquidity?: { usd?: number; base?: number; quote?: number };
  fdv?: number;
  marketCap?: number;
  pairCreatedAt?: number;
  info?: {
    imageUrl?: string;
    websites?: { url?: string; label?: string }[];
    socials?: { url?: string; type?: string; platform?: string; handle?: string }[];
  };
  boosts?: { active?: number };
}

export interface RugHolder {
  address?: string;
  owner?: string;
  pct?: number;
  insider?: boolean;
}

export interface RugReport {
  mint?: string;
  creator?: string;
  creatorBalance?: number;
  token?: { mintAuthority?: string | null; freezeAuthority?: string | null; supply?: number; decimals?: number };
  tokenMeta?: { name?: string; symbol?: string; mutable?: boolean };
  mintAuthority?: string | null;
  freezeAuthority?: string | null;
  risks?: { name?: string; level?: string; description?: string; value?: string }[];
  score_normalised?: number;
  topHolders?: RugHolder[];
  markets?: {
    pubkey?: string;
    liquidityA?: string;
    liquidityB?: string;
    lp?: { lpLockedPct?: number; quoteUSD?: number; baseUSD?: number };
  }[];
  totalHolders?: number;
  rugged?: boolean;
  transferFee?: { pct?: number };
  fileMeta?: { description?: string };
  verification?: { description?: string };
  graphInsidersDetected?: number;
}

export interface GoPlusHolder {
  address?: string;
  percent?: string;
  is_locked?: number | string;
  is_contract?: number | string;
  tag?: string;
}

export interface GoPlusToken {
  [k: string]: unknown;
  is_honeypot?: string;
  is_open_source?: string;
  buy_tax?: string;
  sell_tax?: string;
  owner_address?: string;
  creator_address?: string;
  creator_percent?: string;
  owner_percent?: string;
  holder_count?: string;
  honeypot_with_same_creator?: string;
  holders?: GoPlusHolder[];
  lp_holders?: GoPlusHolder[];
  dex?: { pair?: string; name?: string }[];
}

export interface HoneypotResult {
  summary?: { risk?: string; riskLevel?: number };
  simulationSuccess?: boolean;
  honeypotResult?: { isHoneypot?: boolean };
  simulationResult?: { buyTax?: number; sellTax?: number; transferTax?: number };
  holderAnalysis?: { holders?: string; successful?: string; failed?: string };
}

export interface GtTrade {
  attributes?: {
    block_timestamp?: string;
    tx_hash?: string;
    tx_from_address?: string;
    kind?: string;
    volume_in_usd?: string;
    is_anomalous?: boolean;
  };
}

export interface GtPool {
  id?: string;
  attributes?: {
    name?: string;
    address?: string;
    pool_created_at?: string;
    fdv_usd?: string | null;
    market_cap_usd?: string | null;
    reserve_in_usd?: string;
    volume_usd?: Record<string, string>;
    price_change_percentage?: Record<string, string>;
    transactions?: Record<string, { buys?: number; sells?: number }>;
  };
  relationships?: { base_token?: { data?: { id?: string } } };
}

/** Mint facts read straight from the Solana RPC when RugCheck cannot answer. */
export interface SolanaMintFacts {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  supply: number | null;
  decimals: number | null;
}

export interface RpcHolder {
  account: string;
  owner: string | null;
  pct: number;
}

// ---------- The report Tripwire builds ----------

export type Tone = "bad" | "warn" | "good" | "info";

export interface SourceRef {
  label: string;
  url: string;
}

export interface Flag {
  tone: Tone;
  text: string;
  evidence: string;
  source?: SourceRef;
}

export type EngineKey = "security" | "liquidity" | "holders" | "volume" | "whales" | "narrative";

export interface Engine {
  key: EngineKey;
  name: string;
  weight: number;
  available: boolean;
  score: number | null;
  /** Why the engine was not scored, in plain words. */
  note: string;
  flags: Flag[];
  critical?: boolean;
}

export interface MarketFacts {
  name: string;
  symbol: string;
  imageUrl: string | null;
  main: { pair: string; dex: string; base: string; quote: string; liquidity: number | null };
  pairCount: number;
  liq: number;
  vol: number;
  vol1h: number;
  buys: number;
  sells: number;
  oldest: number | null;
  mcap: number | null;
  price: number | null;
  realShare: number | null;
  pc1: number | null;
  pc24: number | null;
  websites: { label: string; url: string }[];
  socials: { platform: string; url: string }[];
  hasInfo: boolean;
  boosts: number;
}

export interface Holder {
  address: string;
  pct: number;
  insider?: boolean;
  contract?: boolean;
}

export interface WhaleTrade {
  side: "buy" | "sell";
  usd: number;
  wallet: string;
  time: number;
  tx: string;
}

export type CheckState = "pass" | "fail" | "warn" | "unchecked";

export interface NarrativeCheck {
  key: string;
  label: string;
  state: CheckState;
  text: string;
  evidence: string;
  source?: SourceRef;
}

export interface Gate {
  name: string;
  pass: boolean | null;
}

export interface SourceStatus {
  id: string;
  label: string;
  state: "ok" | "error" | "skipped";
  detail: string;
}

export interface Tier {
  key: "green" | "amber" | "red";
  label: string;
  line: string;
}

export interface Report {
  chain: string;
  chainName: string;
  address: string;
  market: MarketFacts | null;
  engines: Record<EngineKey, Engine>;
  score: number | null;
  tier: Tier | null;
  capped: boolean;
  coverage: number;
  summary: string;
  gate: Gate[];
  holders: { list: Holder[]; source: SourceRef } | null;
  whales: { trades: WhaleTrade[]; minUsd: number; source: SourceRef } | null;
  narrative: { checks: NarrativeCheck[]; info: { text: string; evidence: string }[]; description: string | null };
  sources: SourceStatus[];
  readAt: number;
}
