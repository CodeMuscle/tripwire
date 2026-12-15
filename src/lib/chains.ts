/**
 * Which free source covers which chain. Keys are DexScreener chain ids, so any chain
 * DexScreener lists still scans: unknown ids get market data and "not checked" elsewhere.
 *
 * gp: GoPlus token_security chain id. hp: honeypot.is chain id. gt: GeckoTerminal network.
 * bs: Blockscout host (browser-side wallet activity). ex: explorer host.
 */
export interface ChainInfo {
  id: string;
  name: string;
  /** RugCheck covers it (Solana only). */
  rug?: boolean;
  gp?: string;
  hp?: number;
  hpSlug?: string;
  gt?: string;
  bs?: string;
  ex?: string;
  /** Explorer path prefixes; default `address/` and `tx/`. */
  exA?: string;
  exT?: string;
  /** EVM-style 0x addresses, lower-cased for comparison. */
  evm: boolean;
}

type Spec = Omit<ChainInfo, "id" | "evm"> & { evm?: boolean };

const SPECS: Record<string, Spec> = {
  solana: { name: "Solana", rug: true, gt: "solana", ex: "solscan.io", exA: "account/", evm: false },
  ethereum: {
    name: "Ethereum",
    gp: "1",
    hp: 1,
    hpSlug: "ethereum",
    gt: "eth",
    bs: "eth.blockscout.com",
    ex: "etherscan.io",
  },
  bsc: { name: "BNB Chain", gp: "56", hp: 56, hpSlug: "bsc", gt: "bsc", ex: "bscscan.com" },
  base: {
    name: "Base",
    gp: "8453",
    hp: 8453,
    hpSlug: "base",
    gt: "base",
    bs: "base.blockscout.com",
    ex: "basescan.org",
  },
  arbitrum: { name: "Arbitrum", gp: "42161", gt: "arbitrum", bs: "arbitrum.blockscout.com", ex: "arbiscan.io" },
  polygon: { name: "Polygon", gp: "137", gt: "polygon_pos", bs: "polygon.blockscout.com", ex: "polygonscan.com" },
  optimism: {
    name: "Optimism",
    gp: "10",
    gt: "optimism",
    bs: "optimism.blockscout.com",
    ex: "optimistic.etherscan.io",
  },
  avalanche: { name: "Avalanche", gp: "43114", gt: "avax", ex: "snowtrace.io" },
  fantom: { name: "Fantom", gp: "250", gt: "ftm", ex: "ftmscan.com" },
  cronos: { name: "Cronos", gp: "25", gt: "cro", ex: "cronoscan.com" },
  zksync: { name: "zkSync Era", gp: "324", gt: "zksync", ex: "era.zksync.network" },
  linea: { name: "Linea", gp: "59144", gt: "linea", ex: "lineascan.build" },
  blast: { name: "Blast", gp: "81457", gt: "blast", ex: "blastscan.io" },
  mantle: { name: "Mantle", gp: "5000", gt: "mantle", ex: "mantlescan.xyz" },
  scroll: { name: "Scroll", gp: "534352", gt: "scroll", ex: "scrollscan.com" },
  sonic: { name: "Sonic", gp: "146", gt: "sonic", ex: "sonicscan.org" },
  berachain: { name: "Berachain", gp: "80094", gt: "berachain", ex: "berascan.com" },
  abstract: { name: "Abstract", gp: "2741", gt: "abstract", ex: "abscan.org" },
  gnosischain: { name: "Gnosis", gp: "100", gt: "xdai", bs: "gnosis.blockscout.com", ex: "gnosisscan.io" },
  opbnb: { name: "opBNB", gp: "204", gt: "opbnb", ex: "opbnb.bscscan.com" },
  worldchain: { name: "World Chain", gp: "480", gt: "world-chain", ex: "worldscan.org" },
  unichain: { name: "Unichain", gt: "unichain" },
  hyperevm: { name: "HyperEVM", gt: "hyperevm" },
  pulsechain: { name: "PulseChain", gt: "pulsechain" },
  tron: {
    name: "Tron",
    gp: "tron",
    gt: "tron",
    ex: "tronscan.org",
    exA: "#/address/",
    exT: "#/transaction/",
    evm: false,
  },
  ton: { name: "TON", gt: "ton", ex: "tonviewer.com", exA: "", exT: "transaction/", evm: false },
  sui: { name: "Sui", gt: "sui-network", ex: "suivision.xyz", exA: "account/", exT: "txblock/", evm: false },
};

export const CHAINS: Record<string, ChainInfo> = Object.fromEntries(
  Object.entries(SPECS).map(([id, s]) => [id, { ...s, id, evm: s.evm ?? true }]),
);

export const CHAIN_IDS = Object.keys(CHAINS);

const NON_EVM_HINT = new Set([
  "solana",
  "tron",
  "ton",
  "sui",
  "aptos",
  "near",
  "osmosis",
  "injective",
  "starknet",
  "algorand",
  "cardano",
  "hedera",
  "xrpl",
  "stellar",
  "icp",
  "multiversx",
  "bitcoin",
]);

/** Chain info for any DexScreener chain id, including ones Tripwire has no extra source for. */
export function chainInfo(id: string): ChainInfo {
  const known = CHAINS[id];
  if (known) return known;
  const name = String(id || "unknown").replace(/^./, (c) => c.toUpperCase());
  return { id, name, evm: !NON_EVM_HINT.has(id) };
}

export function isValidChainId(id: string): boolean {
  return /^[a-z0-9-]{2,32}$/.test(id);
}

/** Lower-case EVM addresses so lookups match across checksums. */
export function normAddr(chain: string, address: string): string {
  return chainInfo(chain).evm ? String(address).toLowerCase() : String(address);
}

export const EXPLORER = {
  address(chain: string, address: string): string | null {
    const c = chainInfo(chain);
    return c.ex ? `https://${c.ex}/${c.exA ?? "address/"}${address}` : null;
  },
  tx(chain: string, hash: string): string | null {
    const c = chainInfo(chain);
    return c.ex ? `https://${c.ex}/${c.exT ?? "tx/"}${hash}` : null;
  },
};

export const LINKS = {
  dex: (chain: string, pair: string) => `https://dexscreener.com/${chain}/${pair}`,
  rug: (address: string) => `https://rugcheck.xyz/tokens/${address}`,
  goplus: (chain: string, address: string) => `https://gopluslabs.io/token-security/${chainInfo(chain).gp}/${address}`,
  honeypot: (chain: string, address: string) =>
    `https://honeypot.is/${chainInfo(chain).hpSlug ?? "ethereum"}?address=${address}`,
  gecko: (chain: string, pool: string) => `https://www.geckoterminal.com/${chainInfo(chain).gt ?? chain}/pools/${pool}`,
};

export type Detected =
  | { kind: "address"; chain: string | null; q: string }
  | { kind: "pair"; chain: string | null; q: string }
  | { kind: "ticker"; chain: null; q: string }
  | { kind: "unknown"; chain: null; q: string };

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Reads what the user pasted: a contract, a DexScreener or GeckoTerminal link, or a $ticker. */
export function detect(input: string): Detected {
  const s = String(input || "").trim();
  const ds = s.match(/dexscreener\.com\/([a-z0-9-]+)\/([A-Za-z0-9_:.-]+)/i);
  if (ds) return { kind: "pair", chain: ds[1].toLowerCase(), q: ds[2] };
  const gt = s.match(/geckoterminal\.com\/([a-z0-9_-]+)\/pools\/([A-Za-z0-9_:.-]+)/i);
  if (gt) {
    const net = gt[1].toLowerCase();
    const chain = Object.values(CHAINS).find((c) => c.gt === net)?.id ?? net;
    return { kind: "pair", chain, q: gt[2] };
  }
  if (/^0x[a-fA-F0-9]{1,64}::\w+::\w+$/.test(s)) return { kind: "address", chain: "sui", q: s };
  if (/^0x[a-fA-F0-9]{40}$/.test(s)) return { kind: "address", chain: null, q: s };
  if (/^0x[a-fA-F0-9]{64}$/.test(s)) return { kind: "pair", chain: null, q: s };
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(s)) return { kind: "address", chain: "tron", q: s };
  if (/^[EU]Q[A-Za-z0-9_-]{46}$/.test(s)) return { kind: "address", chain: "ton", q: s };
  if (BASE58.test(s)) return { kind: "address", chain: "solana", q: s };
  if (/^\$?[A-Za-z0-9]{1,15}$/.test(s)) return { kind: "ticker", chain: null, q: s.replace(/^\$/, "") };
  return { kind: "unknown", chain: null, q: s };
}

export function isSolanaAddress(a: string): boolean {
  return BASE58.test(a);
}
export function isEvmAddress(a: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(a);
}
