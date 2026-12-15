// Test double for DexScreener, RugCheck, GoPlus, honeypot.is, GeckoTerminal and the Solana RPC.
// It serves trimmed real responses from tests/fixtures. Used only by the Playwright suite;
// production never points here.
import { readFileSync } from "node:fs";
import http from "node:http";

const PORT = Number(process.env.MOCK_PORT ?? 4020);
const dir = new URL("../../fixtures/", import.meta.url);
const fx = (name) => JSON.parse(readFileSync(new URL(`${name}.json`, dir), "utf8"));

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const BRETT = "0x532f27101965dd16442e59d40670faf5ebb142e4";
const tokens = { [BONK]: "dex-bonk", [BRETT]: "dex-brett" };
const allPairs = () => [...fx("dex-bonk").pairs, ...fx("dex-brett").pairs];

/** Real DexScreener pairs are listed by age; keep the fixture's dates as they are. */
function route(method, url) {
  const p = url.pathname;
  const q = url.searchParams;

  // DexScreener
  let m = p.match(/^\/dex\/latest\/dex\/tokens\/([^/]+)$/);
  if (m) {
    const key = m[1].startsWith("0x") ? m[1].toLowerCase() : m[1];
    return tokens[key] ? fx(tokens[key]) : { schemaVersion: "1.0.0", pairs: null };
  }
  if (p === "/dex/latest/dex/search")
    return /brett/i.test(q.get("q") ?? "") ? fx("search-brett") : { schemaVersion: "1.0.0", pairs: [] };
  m = p.match(/^\/dex\/latest\/dex\/pairs\/([^/]+)\/([^/]+)$/);
  if (m) {
    const hit = allPairs().filter((x) => x.chainId === m[1] && x.pairAddress.toLowerCase() === m[2].toLowerCase());
    return { schemaVersion: "1.0.0", pairs: hit.length ? hit : null };
  }
  if (p.startsWith("/dex/orders/v1/")) return { orders: [] };
  m = p.match(/^\/dex\/tokens\/v1\/([^/]+)\/(.+)$/);
  if (m) {
    const want = new Set(
      decodeURIComponent(m[2])
        .split(",")
        .map((a) => (a.startsWith("0x") ? a.toLowerCase() : a)),
    );
    const seen = new Set();
    return allPairs().filter((x) => {
      const a = x.baseToken.address.startsWith("0x") ? x.baseToken.address.toLowerCase() : x.baseToken.address;
      if (x.chainId !== m[1] || !want.has(a) || seen.has(a)) return false;
      seen.add(a);
      return true;
    });
  }

  // RugCheck: only BONK has a report.
  m = p.match(/^\/rug\/v1\/tokens\/([^/]+)\/report$/);
  if (m) return m[1] === BONK ? fx("rug-bonk") : [404, { error: "not found" }];

  // GoPlus and honeypot.is: only BRETT on Base.
  if (p.startsWith("/gp/api/v1/token_security/"))
    return (q.get("contract_addresses") ?? "").toLowerCase() === BRETT
      ? fx("gp-brett")
      : { code: 1, message: "OK", result: {} };
  if (p === "/hp/v2/IsHoneypot")
    return (q.get("address") ?? "").toLowerCase() === BRETT ? fx("hp-brett") : [404, { error: "not found" }];

  // GeckoTerminal
  if (/^\/gt\/api\/v2\/networks\/[^/]+\/trending_pools$/.test(p)) return fx("gt-trend");
  if (/^\/gt\/api\/v2\/networks\/[^/]+\/pools\/[^/]+\/trades$/.test(p)) return fx("gt-trades");
  if (/^\/gt\/api\/v2\/networks\/[^/]+\/pools\/[^/]+\/ohlcv\//.test(p)) return fx("gt-ohlcv");

  // Solana RPC: answers nothing, so the suite sees the "not checked" path.
  if (p === "/rpc" && method === "POST")
    return { jsonrpc: "2.0", id: 1, error: { code: -32601, message: "Not served by the test double" } };

  if (p === "/health") return { ok: true };
  return [404, { error: `no mock for ${p}` }];
}

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
    const send = () => {
      const out = route(req.method, url);
      const [status, body] = Array.isArray(out) && typeof out[0] === "number" ? out : [200, out];
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    req.resume();
    req.on("end", send);
  })
  .listen(PORT, "127.0.0.1", () => console.log(`upstream mock on :${PORT}`));
