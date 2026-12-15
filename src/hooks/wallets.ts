"use client";

import { WALLET_TAGS, type Wallet } from "@/lib/wallets";
import { createStore, useStore } from "./store";

const EMPTY: Wallet[] = [];

export const walletStore = createStore<Wallet[]>("tripwire:wallets", EMPTY, (raw) =>
  Array.isArray(raw)
    ? raw
        .filter(
          (w): w is Wallet =>
            !!w && typeof w === "object" && typeof w.address === "string" && typeof w.chain === "string",
        )
        .map((w) => ({
          chain: w.chain,
          address: w.address,
          label: String(w.label ?? "").slice(0, 40),
          tag: (WALLET_TAGS as readonly string[]).includes(w.tag) ? w.tag : "Other",
          added: Number(w.added) || 0,
        }))
    : EMPTY,
);

export function useWallets(): Wallet[] {
  return useStore(walletStore, EMPTY);
}
