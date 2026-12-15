import "server-only";

/**
 * Fetches JSON from a free upstream with a timeout, a short shared cache and in-flight
 * de-duplication, so a 60-second refresh from many browsers costs one upstream call per window.
 * Errors come back as short, plain sentences ready to show as "not checked: <reason>".
 */

export class UpstreamError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

interface Entry {
  at: number;
  ttl: number;
  value: unknown;
}

const cache = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const MAX_ENTRIES = 2000;

/** Hosts that recently answered 429: back off until this time. */
const cooldown = new Map<string, number>();

function prune() {
  if (cache.size <= MAX_ENTRIES) return;
  const now = Date.now();
  for (const [k, e] of cache) if (now - e.at > e.ttl) cache.delete(k);
  while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
}

export function clearCache() {
  cache.clear();
  inflight.clear();
  cooldown.clear();
}

export interface FetchOpts {
  /** Seconds to reuse a good answer. */
  ttl: number;
  timeoutMs?: number;
  method?: "GET" | "POST";
  body?: unknown;
  /** Name used in error messages, e.g. "GeckoTerminal". */
  name: string;
  /** Extra cache-key part for POST bodies. */
  key?: string;
}

export async function getJson<T>(url: string, opts: FetchOpts): Promise<T> {
  const key = `${opts.method ?? "GET"} ${url} ${opts.key ?? ""}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl * 1000) return hit.value as T;
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const p = fetchJson<T>(url, opts)
    .then((v) => {
      cache.set(key, { at: Date.now(), ttl: opts.ttl, value: v });
      prune();
      return v;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

async function fetchJson<T>(url: string, opts: FetchOpts): Promise<T> {
  const host = new URL(url).host;
  const until = cooldown.get(host);
  if (until && until > Date.now()) throw new UpstreamError(`${opts.name} is rate limiting, try again in a minute`, 429);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 12_000);
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? "GET",
      signal: ctl.signal,
      headers: {
        accept: "application/json",
        "user-agent": "Tripwire token scanner",
        ...(opts.body ? { "content-type": "application/json" } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
    });
  } catch (e) {
    throw new UpstreamError(
      (e as Error).name === "AbortError" ? `${opts.name} timed out` : `${opts.name} could not be reached`,
    );
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 429) {
    cooldown.set(host, Date.now() + 30_000);
    throw new UpstreamError(`${opts.name} is rate limiting, try again in a minute`, 429);
  }
  if (res.status === 404) throw new UpstreamError(`${opts.name} has no record of it`, 404);
  if (!res.ok) throw new UpstreamError(`${opts.name} answered HTTP ${res.status}`, res.status);
  try {
    return (await res.json()) as T;
  } catch {
    throw new UpstreamError(`${opts.name} sent something that is not JSON`);
  }
}

export function errText(e: unknown): string {
  return e instanceof UpstreamError ? e.message : e instanceof Error ? e.message : "unknown error";
}
