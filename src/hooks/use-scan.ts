"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Report } from "@/lib/types";

export type ScanState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; error: string; retrying: boolean }
  | { status: "ready"; report: Report; refreshing: boolean; refreshError: string | null };

export const REFRESH_MS = 60_000;

export async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal, cache: "no-store" });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error("Tripwire's server could not be reached");
  }
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
  return body as T;
}

/**
 * Fetches a URL whenever it changes. The result carries the URL it answers, so a stale answer
 * reads as loading without resetting state inside an effect.
 */
export function useFetch<T>(url: string | null) {
  const [res, setRes] = useState<{ key: string; data?: T; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = url ? `${attempt}|${url}` : null;
  useEffect(() => {
    if (!url || !key) return;
    const c = new AbortController();
    getJson<T>(url, c.signal).then(
      (data) => setRes({ key, data }),
      (e: Error) => {
        if (e.name !== "AbortError") setRes({ key, error: e.message });
      },
    );
    return () => c.abort();
  }, [url, key]);
  const retry = () => setAttempt((n) => n + 1);
  if (!url) return { status: "idle" as const, retry };
  if (!res || res.key !== key) return { status: "loading" as const, retry };
  if (res.error !== undefined) return { status: "error" as const, error: res.error, retry };
  return { status: "ready" as const, data: res.data as T, retry };
}

interface Result {
  key: string;
  report: Report | null;
  error: string | null;
  refreshError: string | null;
}

/**
 * Scans one token, then rescans it every 60 seconds while the tab is visible. A failed refresh
 * keeps the last good report on screen and says the refresh failed.
 */
export function useScan(chain: string | null, address: string | null, autoRefresh: boolean) {
  const key = chain && address ? `${chain}:${address}` : null;
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [nextAt, setNextAt] = useState<number | null>(null);
  const ctl = useRef<AbortController | null>(null);

  const run = useCallback(
    (quiet: boolean) => {
      if (!key || !chain || !address) return;
      ctl.current?.abort();
      const c = new AbortController();
      ctl.current = c;
      const settle = () => {
        if (ctl.current !== c) return;
        setBusy(false);
        setNextAt(Date.now() + REFRESH_MS);
      };
      getJson<Report>(
        `/api/scan?chain=${encodeURIComponent(chain)}&address=${encodeURIComponent(address)}`,
        c.signal,
      ).then(
        (report) => {
          setRes({ key, report, error: null, refreshError: null });
          settle();
        },
        (e: Error) => {
          if (e.name === "AbortError") return;
          setRes((prev) =>
            quiet && prev?.key === key && prev.report
              ? { ...prev, refreshError: e.message }
              : { key, report: null, error: e.message, refreshError: null },
          );
          settle();
        },
      );
    },
    [key, chain, address],
  );

  useEffect(() => {
    if (!key) return;
    run(false);
    return () => ctl.current?.abort();
  }, [key, run]);

  useEffect(() => {
    if (!autoRefresh || !key) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible" && nextAt !== null && Date.now() >= nextAt) {
        setBusy(true);
        run(true);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [autoRefresh, key, nextAt, run]);

  let state: ScanState;
  if (!key) state = { status: "idle" };
  else if (!res || res.key !== key) state = { status: "loading" };
  else if (!res.report) state = { status: "error", error: res.error ?? "Unknown error", retrying: busy };
  else state = { status: "ready", report: res.report, refreshing: busy, refreshError: res.refreshError };

  const refresh = () => {
    setBusy(true);
    run(true);
  };

  return { state, refresh, nextAt: autoRefresh && state.status === "ready" ? nextAt : null };
}
