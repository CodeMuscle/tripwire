"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Evidence, MarketFactsView, SourcesView } from "@/components/report/evidence";
import { HoldersView, WhalesView } from "@/components/report/flows";
import { NarrativeView } from "@/components/report/narrative";
import { PriceChart } from "@/components/report/price-chart";
import { Record } from "@/components/report/record";
import { Skeleton, ErrorNote } from "@/components/report/bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CHAINS, detect, isValidChainId } from "@/lib/chains";
import { short, usd } from "@/lib/format";
import { useSettings } from "@/hooks/settings";
import { useFetch, useScan } from "@/hooks/use-scan";

interface Candidate {
  chain: string;
  chainName: string;
  address: string;
  name: string;
  symbol: string;
  liq: number;
}

const CHAIN_OPTIONS = Object.entries(CHAINS)
  .map(([id, c]) => ({ id, name: c.name }))
  .sort((a, b) => a.name.localeCompare(b.name));

function useResolve(q: string | null, chain: string) {
  const state = useFetch<{ candidates: Candidate[] }>(
    q ? `/api/resolve?q=${encodeURIComponent(q)}${chain ? `&chain=${encodeURIComponent(chain)}` : ""}` : null,
  );
  return state;
}

export function Scanner() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const settings = useSettings();

  const rawChain = params.get("chain") ?? "";
  const chain = isValidChainId(rawChain) ? rawChain : "";
  const address = params.get("address");
  const q = address ? null : params.get("q");

  const resolved = useResolve(q, chain);
  const { state, refresh, nextAt } = useScan(address ? chain : null, address, settings.autoRefresh);

  // One match: go straight to the report, replacing the search step in history.
  useEffect(() => {
    if (resolved.status === "ready" && resolved.data.candidates.length === 1) {
      const c = resolved.data.candidates[0];
      router.replace(`${path}?chain=${c.chain}&address=${c.address}`);
    }
  }, [resolved, router, path]);

  return (
    <div className="space-y-10">
      {!address ? (
        <header className="max-w-[62ch] pt-10">
          <h1 className="text-[clamp(2.25rem,1.6rem+2.6vw,3.5rem)] leading-[1.05]">Check a token before you buy it</h1>
          <p className="text-ink-2 mt-3 text-[17px] leading-relaxed">
            Paste a contract or a ticker from any chain. Tripwire reads the public record and gives a 0 to 100 risk
            score, with the evidence for every flag and a plain &ldquo;not checked&rdquo; wherever a source could not
            answer.
          </p>
        </header>
      ) : (
        <div className="pt-6" />
      )}
      <ScanForm key={`${address ?? ""}|${q ?? ""}|${chain}`} initial={address ?? q ?? ""} chain={chain} />

      {q ? <Candidates state={resolved} q={q} /> : null}

      {address && chain ? (
        state.status === "loading" || state.status === "idle" ? (
          <ReportSkeleton />
        ) : state.status === "error" ? (
          <div role="alert" className="border-red/40 bg-red-soft sweep relative space-y-3 rounded-xl border p-5">
            <h2 className="text-red text-xl">The scan did not finish</h2>
            <p className="text-ink-2 text-[15px]">{state.error}</p>
            <Button variant="secondary" onClick={refresh} disabled={state.retrying}>
              {state.retrying ? "Trying again" : "Try again"}
            </Button>
          </div>
        ) : (
          <div className="space-y-12">
            <Record
              report={state.report}
              refreshing={state.refreshing}
              refreshError={state.refreshError}
              nextAt={nextAt}
              onRefresh={refresh}
            />
            <MarketFactsView report={state.report} />
            {state.report.market ? (
              <PriceChart chain={state.report.chain} pool={state.report.market.main.pair} />
            ) : null}
            <Evidence report={state.report} />
            <div className="grid gap-x-10 gap-y-12 xl:grid-cols-2">
              <HoldersView report={state.report} />
              <WhalesView report={state.report} />
            </div>
            <NarrativeView report={state.report} />
            <SourcesView report={state.report} />
          </div>
        )
      ) : address && !chain ? (
        <p role="alert" className="text-red text-[15px]">
          That link has no known chain. Pick one and scan again.
        </p>
      ) : !q ? (
        <EmptyState />
      ) : null}
    </div>
  );
}

function ScanForm({ initial, chain }: { initial: string; chain: string }) {
  const router = useRouter();
  const path = usePathname();
  const [text, setText] = useState(initial);
  const [pick, setPick] = useState(chain);
  const [hint, setHint] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const input = text.trim();
    if (!input) {
      setHint("Paste a contract address, a pool link or a ticker");
      return;
    }
    const d = detect(input);
    if (d.kind === "unknown") {
      setHint("That does not look like a contract address, a DexScreener or GeckoTerminal link, or a ticker");
      return;
    }
    setHint(null);
    const sp = new URLSearchParams();
    sp.set("q", input);
    if (pick) sp.set("chain", pick);
    router.push(`${path}?${sp.toString()}`);
  };

  return (
    <form onSubmit={submit} className="space-y-2" role="search" aria-label="Scan a token">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="scan-input">Contract, pool link or ticker</Label>
          <Input
            id="scan-input"
            data-command="Type a contract or ticker to scan"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Contract address, DexScreener link, or $TICKER"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={hint ? true : undefined}
            aria-describedby={hint ? "scan-hint" : undefined}
            className="fig"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="scan-chain">Chain</Label>
          <select
            id="scan-chain"
            value={pick}
            onChange={(e) => setPick(e.target.value)}
            className="border-input bg-paper-2 text-ink focus-visible:outline-focus h-10 w-full rounded-md border px-3 text-[15px] focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
          >
            <option value="">Any chain, detect it</option>
            {CHAIN_OPTIONS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" size="default">
          <Search className="size-4" aria-hidden="true" />
          Scan
        </Button>
      </div>
      {hint ? (
        <p id="scan-hint" role="alert" className="text-red text-sm">
          {hint}
        </p>
      ) : (
        <p className="text-muted-foreground text-sm">
          Any chain DexScreener lists. Pick a chain only when an address or ticker exists on more than one.
        </p>
      )}
    </form>
  );
}

function Candidates({ state, q }: { state: ReturnType<typeof useResolve>; q: string }) {
  if (state.status === "loading" || state.status === "idle")
    return (
      <div className="space-y-2" aria-busy="true">
        <p className="text-muted-foreground text-[15px]">Looking up {q} on DexScreener</p>
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  if (state.status === "error")
    return <ErrorNote onRetry={state.retry}>DexScreener did not answer the lookup: {state.error}</ErrorNote>;
  if (!state.data.candidates.length)
    return (
      <p className="border-rule text-ink-2 rounded-md border border-dashed px-3 py-2 text-[15px]">
        DexScreener lists no token for &ldquo;{q}&rdquo;. Check the address, or pick the chain if it is new.
      </p>
    );
  if (state.data.candidates.length === 1) return <ReportSkeleton />;
  return (
    <section aria-labelledby="cands-title" className="panel sweep fx-edge space-y-3">
      <h2 id="cands-title" className="text-xl">
        {state.data.candidates.length} tokens match &ldquo;{q}&rdquo;
      </h2>
      <p className="text-muted-foreground text-[15px]">
        Deepest liquidity first. Copies often share a ticker, so check the chain and the address.
      </p>
      <ul className="border-rule-2 border-t">
        {state.data.candidates.map((c) => (
          <li key={`${c.chain}:${c.address}`} className="border-rule border-b">
            <Link
              href={`/?chain=${c.chain}&address=${c.address}`}
              className="hover:bg-paper-3 flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 px-1 py-2 no-underline"
            >
              <span className="text-ink font-medium">
                {c.name} <span className="text-muted-foreground">${c.symbol}</span>
              </span>
              <Badge>{c.chainName}</Badge>
              <span className="fig text-ink-2 text-sm" title={c.address}>
                {short(c.address)}
              </span>
              <span className="fig text-ink-2 ml-auto text-sm">{usd(c.liq)} liquidity</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReportSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <p className="text-muted-foreground text-[15px]">
        Reading DexScreener, the security sources, holders and recent trades. Usually under ten seconds.
      </p>
      <Skeleton className="h-[340px] w-full rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <section
      aria-labelledby="how-title"
      className="panel sweep fx-edge grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
    >
      <div>
        <h2 id="how-title" className="text-2xl">
          What a scan reads
        </h2>
        <p className="text-ink-2 mt-2 max-w-[55ch] text-[15px]">
          Six engines, each from free public data. When a source cannot answer, the report says &ldquo;not
          checked&rdquo; and leaves that engine out of the score rather than guessing.
        </p>
        <p className="mt-3 text-[15px]">
          No token in mind? <Link href="/trending">Start from the trending shortlist</Link>.
        </p>
      </div>
      <dl className="grid gap-x-8 sm:grid-cols-2">
        {[
          [
            "Security, 30%",
            "Mint and freeze authority, honeypot and tax simulation, owner powers. RugCheck on Solana, GoPlus and honeypot.is on EVM chains.",
          ],
          [
            "Liquidity, 20%",
            "Depth against market cap, how much of the pool is native coin or stablecoin, LP locked or burned.",
          ],
          ["Holders, 15%", "Top 10 and largest wallet share, insiders, creator balance."],
          ["Volume, 15%", "Daily volume against liquidity and market cap, buy and sell balance."],
          ["Whale trades, 10%", "Large buys and sells in the main pool over the last day, from GeckoTerminal."],
          [
            "Narrative, 10%",
            "Website, X, community links, a real site, a description, and whether an older token owns the name.",
          ],
        ].map(([t, d]) => (
          <div key={t} className="border-rule border-b py-3">
            <dt className="text-ink font-medium">{t}</dt>
            <dd className="text-muted-foreground mt-0.5 text-sm">{d}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
