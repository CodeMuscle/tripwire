"use client";

import { useSyncExternalStore } from "react";

/**
 * A tiny localStorage-backed store shared across tabs of this browser. Nothing here is
 * ever sent to Tripwire's server.
 */
export function createStore<T>(key: string, initial: T, revive: (raw: unknown) => T = (r) => r as T) {
  let value: T = initial;
  let loaded = false;
  const subs = new Set<() => void>();

  const load = () => {
    if (loaded || typeof window === "undefined") return;
    loaded = true;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) value = revive(JSON.parse(raw));
    } catch {
      value = initial;
    }
  };

  const emit = () => subs.forEach((f) => f());

  const store = {
    get(): T {
      load();
      return value;
    },
    set(next: T | ((prev: T) => T)) {
      load();
      value = typeof next === "function" ? (next as (p: T) => T)(value) : next;
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Private mode or full storage: keep it in memory for this tab.
      }
      emit();
    },
    subscribe(f: () => void) {
      subs.add(f);
      const onStorage = (e: StorageEvent) => {
        if (e.key !== key) return;
        loaded = false;
        load();
        emit();
      };
      window.addEventListener("storage", onStorage);
      return () => {
        subs.delete(f);
        window.removeEventListener("storage", onStorage);
      };
    },
  };
  return store;
}

export function useStore<T>(store: ReturnType<typeof createStore<T>>, server: T): T {
  return useSyncExternalStore(store.subscribe, store.get, () => server);
}

const noop = () => () => {};

/** False during the server render and hydration, true after. Forms that copy stored values into state wait for it. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
