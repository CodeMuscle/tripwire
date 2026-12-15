import type { Engine, EngineKey, Flag, SourceRef, Tone } from "@/lib/types";

/** Weights of the six engines in the 0 to 100 score. Missing engines drop out of the average. */
export const WEIGHTS: Record<EngineKey, number> = {
  security: 30,
  liquidity: 20,
  holders: 15,
  volume: 15,
  whales: 10,
  narrative: 10,
};

export const ENGINE_KEYS = Object.keys(WEIGHTS) as EngineKey[];

export const ENGINE_NAMES: Record<EngineKey, string> = {
  security: "Security",
  liquidity: "Liquidity",
  holders: "Holders",
  volume: "Volume",
  whales: "Whale trades",
  narrative: "Narrative",
};

/** One engine: starts at 100, and each flag can take points off. */
export class EngineBuilder {
  private score = 100;
  private flags: Flag[] = [];
  critical = false;

  constructor(private key: EngineKey) {}

  add(tone: Tone, text: string, evidence: string, source?: SourceRef, penalty = 0): this {
    this.flags.push(source ? { tone, text, evidence, source } : { tone, text, evidence });
    this.score -= penalty;
    return this;
  }

  done(): Engine {
    return {
      key: this.key,
      name: ENGINE_NAMES[this.key],
      weight: WEIGHTS[this.key],
      available: true,
      score: Math.max(0, Math.min(100, Math.round(this.score))),
      note: "",
      flags: this.flags,
      ...(this.critical ? { critical: true } : {}),
    };
  }
}

export function unavailable(key: EngineKey, note: string, flags: Flag[] = []): Engine {
  return { key, name: ENGINE_NAMES[key], weight: WEIGHTS[key], available: false, score: null, note, flags };
}

export const DEAD = new Set([
  "0x000000000000000000000000000000000000dead",
  "0x0000000000000000000000000000000000000000",
]);
