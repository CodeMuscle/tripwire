import { afterEach, describe, expect, it, vi } from "vitest";
import { clearCache, getJson, UpstreamError } from "@/server/http";
import { isPrivateAddress, parseSite } from "@/server/site";

afterEach(() => {
  vi.unstubAllGlobals();
  clearCache();
});

describe("getJson", () => {
  it("caches answers and shares one in-flight request", async () => {
    const fetchMock = vi.fn(async () => Response.json({ n: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    const opts = { ttl: 60, name: "Test" };
    const [a, b] = await Promise.all([
      getJson("https://api.example.org/x", opts),
      getJson("https://api.example.org/x", opts),
    ]);
    await getJson("https://api.example.org/x", opts);
    expect(a).toEqual({ n: 1 });
    expect(b).toEqual({ n: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("backs off a host after a 429 and explains errors in plain words", async () => {
    const fetchMock = vi.fn(async () => new Response("slow down", { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(getJson("https://api.example.org/a", { ttl: 0, name: "Example" })).rejects.toThrow(
      "Example is rate limiting",
    );
    await expect(getJson("https://api.example.org/b", { ttl: 0, name: "Example" })).rejects.toBeInstanceOf(
      UpstreamError,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not cache failures", async () => {
    let n = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => (n++ ? Response.json({ ok: true }) : new Response("no", { status: 500 }))),
    );
    await expect(getJson("https://api.example.org/c", { ttl: 60, name: "Example" })).rejects.toThrow(
      "Example answered HTTP 500",
    );
    await expect(getJson("https://api.example.org/c", { ttl: 60, name: "Example" })).resolves.toEqual({ ok: true });
  });

  it("reports a 404 as no record", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );
    await expect(getJson("https://api.example.org/d", { ttl: 0, name: "Example" })).rejects.toThrow(
      "Example has no record of it",
    );
  });
});

describe("site reads", () => {
  it("blocks private and local addresses", () => {
    for (const ip of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
    ])
      expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "1.1.1.1", "2606:4700::1111"]) expect(isPrivateAddress(ip), ip).toBe(false);
  });

  it("reads title, description and word count, ignoring scripts", () => {
    const html =
      '<html><head><title>Coin &amp; Co</title><meta name="description" content="A token for &lt;builders&gt;"></head><body><script>var a = "lots of words here";</script><p>One two three</p><p>four &amp;lt; five</p></body></html>';
    const r = parseSite("https://example.org", html);
    expect(r).toMatchObject({ ok: true, title: "Coin & Co", desc: "A token for <builders>", words: 6 });
  });
});
