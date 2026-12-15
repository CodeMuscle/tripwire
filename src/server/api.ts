import "server-only";
import { env } from "./env";

/**
 * Shared bits for the route handlers: a per-client rate limit that protects the free
 * upstream quotas, and JSON helpers that never cache.
 */

const buckets = new Map<string, { n: number; reset: number }>();

export function clientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip") || "local";
}

/** Fixed one-minute windows. Returns seconds to wait, or 0 when allowed. */
export function limited(req: Request, cost = 1): number {
  const max = env.rateLimit;
  if (!max) return 0;
  const k = clientKey(req);
  const now = Date.now();
  const b = buckets.get(k);
  if (!b || b.reset <= now) {
    buckets.set(k, { n: cost, reset: now + 60_000 });
    if (buckets.size > 10_000) for (const [key, v] of buckets) if (v.reset <= now) buckets.delete(key);
    return 0;
  }
  if (b.n + cost > max) return Math.ceil((b.reset - now) / 1000);
  b.n += cost;
  return 0;
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}

export function fail(message: string, status = 400, headers: Record<string, string> = {}): Response {
  return json({ error: message }, status, headers);
}

export function tooMany(wait: number): Response {
  return fail(`Too many requests from this browser. Try again in ${wait} seconds.`, 429, {
    "retry-after": String(wait),
  });
}
