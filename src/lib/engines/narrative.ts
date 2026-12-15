import { chainInfo, LINKS } from "@/lib/chains";
import { clip, hostOf, num, usd } from "@/lib/format";
import type { DexPair, Engine, MarketFacts, NarrativeCheck, Report, RugReport, SourceRef } from "@/lib/types";
import { EngineBuilder, unavailable } from "./core";

/** The token's own site, read by the server. */
export type SiteRead =
  { ok: true; url: string; title: string; desc: string; words: number } | { ok: false; url: string; err: string };

export interface NarrativeInput {
  mf: MarketFacts | null;
  chain: string;
  address: string;
  rug: RugReport | null;
  site: SiteRead | null;
  /** Pairs from a DexScreener search for the ticker, or the error. */
  twins: { pairs: DexPair[] } | { err: string } | null;
  orders: { list: { type?: string; status?: string }[] } | { err: string } | null;
}

const BUILDER =
  /(^|\.)(linktr\.ee|carrd\.co|vercel\.app|netlify\.app|github\.io|wixsite\.com|webflow\.io|framer\.website|framer\.ai|notion\.site|beacons\.ai|bio\.link|pump\.fun|gitbook\.io|super\.site|godaddysites\.com|weebly\.com|blogspot\.com|start\.page|wordpress\.com)$/i;

const PENALTY: Record<string, Partial<Record<NarrativeCheck["state"], number>>> = {
  website: { fail: 15 },
  x: { fail: 15, warn: 8 },
  chat: { fail: 10 },
  site: { warn: 10 },
  desc: { fail: 10 },
  copy: { warn: 25 },
};

export function narrativeChecks(n: NarrativeInput): Report["narrative"] {
  const { mf } = n;
  const checks: NarrativeCheck[] = [];
  const add = (
    key: string,
    label: string,
    state: NarrativeCheck["state"],
    text: string,
    evidence = "",
    source?: SourceRef,
  ) => checks.push(source ? { key, label, state, text, evidence, source } : { key, label, state, text, evidence });
  const ds: SourceRef | undefined = mf ? { label: "DexScreener", url: LINKS.dex(n.chain, mf.main.pair) } : undefined;

  if (!mf) {
    const why = "DexScreener has no pools for this token, so its listed links could not be read";
    add("website", "Website listed", "unchecked", "Not checked", why);
    add("x", "X account listed", "unchecked", "Not checked", why);
    add("chat", "Telegram or Discord listed", "unchecked", "Not checked", why);
  } else {
    const w = mf.websites[0];
    if (w)
      add(
        "website",
        "Website listed",
        "pass",
        hostOf(w.url) ?? w.url,
        BUILDER.test(hostOf(w.url) ?? "")
          ? "Hosted on a free site builder. Cheap to set up, which proves nothing either way"
          : "From the token's DexScreener listing",
        ds,
      );
    else
      add("website", "Website listed", "fail", "No website listed", "Nothing on the token's DexScreener listing", ds);
    const x = mf.socials.find((s) => s.platform === "twitter");
    if (!x)
      add("x", "X account listed", "fail", "No X account listed", "Nothing on the token's DexScreener listing", ds);
    else if (/\/(i\/communities|status)\//i.test(x.url))
      add(
        "x",
        "X account listed",
        "warn",
        "Points to an X community or a single post, not an account",
        "Common for tokens with no team",
        ds,
      );
    else
      add(
        "x",
        "X account listed",
        "pass",
        x.url.replace(/^https?:\/\/(www\.)?/, ""),
        "From the token's DexScreener listing",
        ds,
      );
    const c = mf.socials.filter((s) => s.platform === "telegram" || s.platform === "discord");
    if (c.length)
      add(
        "chat",
        "Telegram or Discord listed",
        "pass",
        c.map((s) => (s.platform === "telegram" ? "Telegram" : "Discord")).join(" and "),
        "From the token's DexScreener listing",
        ds,
      );
    else
      add(
        "chat",
        "Telegram or Discord listed",
        "fail",
        "No community chat listed",
        "Nothing on the token's DexScreener listing",
        ds,
      );
  }

  const s = n.site;
  if (!mf?.websites.length)
    add("site", "Website has real content", "unchecked", "Not checked", "There is no website to read");
  else if (!s || !s.ok)
    add(
      "site",
      "Website has real content",
      "unchecked",
      "Not checked",
      `The site could not be read${s && !s.ok ? ` (${s.err})` : ""}`,
    );
  else if (s.words < 120)
    add(
      "site",
      "Website has real content",
      "warn",
      `Thin page: about ${s.words} words`,
      s.title ? `Title: ${clip(s.title, 80)}` : "No page title",
      {
        label: "Website",
        url: s.url,
      },
    );
  else
    add(
      "site",
      "Website has real content",
      "pass",
      `About ${s.words.toLocaleString("en")} words of text`,
      s.title ? `Title: ${clip(s.title, 80)}` : "No page title",
      {
        label: "Website",
        url: s.url,
      },
    );

  const rugDesc = n.rug?.fileMeta?.description || n.rug?.verification?.description || "";
  const desc = clip(rugDesc || (s?.ok ? s.desc : "") || "", 280);
  if (desc)
    add(
      "desc",
      "Says what it is",
      "pass",
      `"${desc}"`,
      rugDesc ? "From the token's metadata via RugCheck" : "From the website's own summary",
      rugDesc ? { label: "RugCheck", url: LINKS.rug(n.address) } : s?.ok ? { label: "Website", url: s.url } : undefined,
    );
  else if (s?.ok)
    add(
      "desc",
      "Says what it is",
      "fail",
      "No description found",
      "Neither the token metadata nor the website gives one",
    );
  else
    add(
      "desc",
      "Says what it is",
      "unchecked",
      "Not checked",
      "No description in the token metadata, and the website could not be read",
    );

  if (!mf)
    add("copy", "Not a copy of another token", "unchecked", "Not checked", "No DexScreener pools for this token");
  else if (!n.twins || "err" in n.twins)
    add(
      "copy",
      "Not a copy of another token",
      "unchecked",
      "Not checked",
      n.twins && "err" in n.twins ? n.twins.err : "Ticker search did not run",
    );
  else {
    const sym = mf.symbol.toLowerCase();
    const me = n.address.toLowerCase();
    const others = new Map<string, { chain: string; liq: number; oldest: number | null; pair: string }>();
    for (const p of n.twins.pairs) {
      if (!p.baseToken || String(p.baseToken.symbol).toLowerCase() !== sym) continue;
      if (String(p.baseToken.address).toLowerCase() === me) continue;
      const k = `${p.chainId}:${p.baseToken.address}`;
      const o = others.get(k) ?? { chain: String(p.chainId), liq: 0, oldest: null, pair: String(p.pairAddress) };
      o.liq += num(p.liquidity?.usd) ?? 0;
      const c = num(p.pairCreatedAt);
      if (c && (o.oldest === null || c < o.oldest)) o.oldest = c;
      others.set(k, o);
    }
    const list = [...others.values()];
    // A namesake looks like the original when it is older and still has real liquidity. A newer
    // token, however big, does not make this one a copy. When either age is unknown, only a much
    // bigger namesake counts.
    const originals = list
      .filter((o) =>
        mf.oldest && o.oldest ? o.oldest < mf.oldest - 864e5 && o.liq >= mf.liq * 0.25 : o.liq > mf.liq * 2,
      )
      .sort((a, b) => b.liq - a.liq);
    if (originals.length) {
      const b = originals[0];
      const days = mf.oldest && b.oldest ? Math.round((mf.oldest - b.oldest) / 864e5) : null;
      add(
        "copy",
        "Not a copy of another token",
        "warn",
        `${originals.length} other $${mf.symbol} token${originals.length > 1 ? "s look" : " looks"} like the original`,
        `Biggest: ${chainInfo(b.chain).name}, ${usd(b.liq)} liquidity${
          days !== null ? `, first pool ${days} days earlier` : ", ages unknown"
        }. This one may be riding its name`,
        { label: "DexScreener", url: LINKS.dex(b.chain, b.pair) },
      );
    } else
      add(
        "copy",
        "Not a copy of another token",
        "pass",
        list.length
          ? `${list.length} other $${mf.symbol} token${list.length > 1 ? "s" : ""}, none older with real liquidity`
          : `No other $${mf.symbol} token in DexScreener search`,
        "DexScreener search returns up to 30 pools, so very small copies can be missed",
      );
  }

  // Paid listing items: shown, never scored. Paying proves budget, not product.
  const info: Report["narrative"]["info"] = [];
  if (mf?.boosts)
    info.push({ text: `Boosted on DexScreener (${mf.boosts} active)`, evidence: "Someone paid to promote it" });
  if (n.orders && "list" in n.orders) {
    const ok = n.orders.list.filter((o) => /approved/i.test(o.status ?? ""));
    if (ok.some((o) => /tokenProfile/i.test(o.type ?? "")))
      info.push({ text: "Paid for a DexScreener profile", evidence: "Someone cared enough to fill in the listing" });
    if (ok.some((o) => /communityTakeover/i.test(o.type ?? "")))
      info.push({ text: "Community took over the listing", evidence: "The original team may have left" });
  }
  return { checks, info, description: desc || null };
}

/** Scores the free narrative checks. The AI read is shown apart and never scored. */
export function narrativeEngine(nar: Report["narrative"]): Engine {
  const checked = nar.checks.filter((c) => c.state !== "unchecked");
  if (checked.length < 3)
    return unavailable(
      "narrative",
      `Only ${checked.length} of ${nar.checks.length} narrative checks could run, too few to score`,
    );
  const e = new EngineBuilder("narrative");
  for (const c of nar.checks) {
    const tone = c.state === "pass" ? "good" : c.state === "fail" ? "bad" : c.state === "warn" ? "warn" : "info";
    const text = c.state === "unchecked" ? `Not checked: ${c.label.toLowerCase()}` : `${c.label}: ${c.text}`;
    e.add(tone, text, c.evidence, c.source, PENALTY[c.key]?.[c.state] ?? 0);
  }
  return e.done();
}
