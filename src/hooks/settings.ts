"use client";

import { useSyncExternalStore } from "react";
import { createStore, useStore } from "./store";

export const PUBLIC_SOLANA_RPC = "https://api.mainnet-beta.solana.com";

export interface Settings {
  /** Solana RPC address for wallet activity, e.g. a QuickNode or Helius URL. Empty uses the public one. */
  solanaRpc: string;
  /** A Helius API key. When set it wins over solanaRpc. */
  heliusKey: string;
  /** Smallest trade shown in the whale table, in USD. */
  minUsd: number;
  /** Rescan the open token every 60 seconds while the tab is visible. */
  autoRefresh: boolean;
  /** Keep the Anthropic key in this browser between visits. */
  rememberKey: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  solanaRpc: "",
  heliusKey: "",
  minUsd: 2000,
  autoRefresh: true,
  rememberKey: false,
};

export const settingsStore = createStore<Settings>("tripwire:settings", DEFAULT_SETTINGS, (raw) => {
  const r = (raw ?? {}) as Partial<Settings>;
  return {
    solanaRpc: typeof r.solanaRpc === "string" && /^https:\/\//.test(r.solanaRpc) ? r.solanaRpc : "",
    heliusKey: typeof r.heliusKey === "string" ? r.heliusKey : "",
    minUsd: Number.isFinite(r.minUsd) && (r.minUsd as number) >= 0 ? (r.minUsd as number) : DEFAULT_SETTINGS.minUsd,
    autoRefresh: typeof r.autoRefresh === "boolean" ? r.autoRefresh : true,
    rememberKey: !!r.rememberKey,
  };
});

export function useSettings(): Settings {
  return useStore(settingsStore, DEFAULT_SETTINGS);
}

export function solanaRpcUrl(s: Settings): string {
  if (s.heliusKey.trim()) return `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(s.heliusKey.trim())}`;
  return s.solanaRpc.trim() || PUBLIC_SOLANA_RPC;
}

/**
 * The Anthropic key. Kept in memory for this tab, and in localStorage only when the user ticks
 * "remember". Never sent anywhere but api.anthropic.com.
 */
const KEY_NAME = "tripwire:anthropic-key";
let memoryKey = "";
const keySubs = new Set<() => void>();

export const aiKey = {
  get(): string {
    if (memoryKey) return memoryKey;
    try {
      return window.localStorage.getItem(KEY_NAME) ?? "";
    } catch {
      return "";
    }
  },
  set(k: string, remember: boolean) {
    memoryKey = k;
    try {
      if (remember && k) window.localStorage.setItem(KEY_NAME, k);
      else window.localStorage.removeItem(KEY_NAME);
    } catch {
      // ignore
    }
    keySubs.forEach((f) => f());
  },
  subscribe(f: () => void) {
    keySubs.add(f);
    return () => {
      keySubs.delete(f);
    };
  },
};

export function useAiKey(): string {
  return useSyncExternalStore(aiKey.subscribe, aiKey.get, () => "");
}
