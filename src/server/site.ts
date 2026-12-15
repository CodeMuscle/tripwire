import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { SiteRead } from "@/lib/engines/narrative";
import { env } from "./env";

/**
 * Reads a token's own website for the narrative checks: title, description and word count.
 * The URL comes from the token's promoters, so the read is fenced: https only, port 443,
 * public addresses only (checked on every redirect), no cookies, 9 s and 400 KB at most.
 */

const MAX_BYTES = 400_000;
const cache = new Map<string, { at: number; v: SiteRead }>();

function privateV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) return privateV4(ip);
  const s = ip.toLowerCase();
  const mapped = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return privateV4(mapped[1]);
  return (
    s === "::" ||
    s === "::1" ||
    s.startsWith("fc") ||
    s.startsWith("fd") ||
    s.startsWith("fe8") ||
    s.startsWith("fe9") ||
    s.startsWith("fea") ||
    s.startsWith("feb") ||
    s.startsWith("ff")
  );
}

async function assertPublic(u: URL): Promise<void> {
  if (u.protocol !== "https:") throw new Error("not https");
  if (u.port && u.port !== "443") throw new Error("unusual port");
  if (u.username || u.password) throw new Error("credentials in the link");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) throw new Error("bare IP address");
  if (/(^|\.)(localhost|local|internal|lan|home|corp)$/i.test(host)) throw new Error("not a public host");
  const addrs = await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) throw new Error("not a public host");
}

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    // Last, so "&amp;lt;" stays "&lt;".
    .replace(/&amp;/g, "&");

export function parseSite(url: string, html: string): SiteRead {
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim();
  const meta = (name: string) => {
    const re = new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]*>`, "i");
    const tag = html.match(re)?.[0] ?? "";
    return decode(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? "").trim();
  };
  const body = (html.match(/<body[\s\S]*<\/body>/i)?.[0] ?? html)
    .replace(/<(script|style|noscript|template|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  const text = decode(body).replace(/\s+/g, " ").trim();
  return {
    ok: true,
    url,
    title,
    desc: meta("description") || meta("og:description"),
    words: text ? text.split(" ").length : 0,
  };
}

export async function readSite(raw: string): Promise<SiteRead> {
  if (!env.siteReads) return { ok: false, url: raw, err: "site reads are turned off on this server" };
  const hit = cache.get(raw);
  if (hit && Date.now() - hit.at < 600_000) return hit.v;
  const v = await readOnce(raw);
  cache.set(raw, { at: Date.now(), v });
  if (cache.size > 500) cache.delete(cache.keys().next().value as string);
  return v;
}

async function readOnce(raw: string): Promise<SiteRead> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9_000);
  try {
    let url = new URL(raw);
    if (url.protocol === "http:") url.protocol = "https:";
    for (let hop = 0; hop < 4; hop++) {
      await assertPublic(url);
      const res = await fetch(url, {
        redirect: "manual",
        signal: ctl.signal,
        credentials: "omit",
        cache: "no-store",
        headers: { accept: "text/html", "user-agent": "Tripwire token scanner (reads title and text only)" },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) throw new Error(`HTTP ${res.status} without a target`);
        url = new URL(loc, url);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (!/text\/html|application\/xhtml/i.test(res.headers.get("content-type") ?? ""))
        throw new Error("not a web page");
      const reader = res.body?.getReader();
      if (!reader) throw new Error("empty answer");
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (size < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        size += value.byteLength;
      }
      await reader.cancel().catch(() => {});
      const html = new TextDecoder().decode(Buffer.concat(chunks).subarray(0, MAX_BYTES));
      return parseSite(url.toString(), html);
    }
    throw new Error("too many redirects");
  } catch (e) {
    const m = (e as Error).name === "AbortError" ? "timed out" : (e as Error).message || "could not be read";
    return { ok: false, url: raw, err: /fetch failed|ENOTFOUND|ECONN/i.test(m) ? "could not be reached" : m };
  } finally {
    clearTimeout(timer);
  }
}
