"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ErrorNote, NotChecked, SectionHead, Skeleton, SourceLink } from "@/components/report/bits";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CHAINS, chainInfo } from "@/lib/chains";
import { ago, hours, signedPct, usd, count } from "@/lib/format";
import { FILTERS, type TrendRow } from "@/lib/trending";
import { cn } from "@/lib/utils";
import { useFetch } from "@/hooks/use-scan";

const MAIN = ["solana", "base", "ethereum", "bsc", "arbitrum", "tron"];
const MORE = Object.values(CHAINS)
  .filter((c) => c.gt && !MAIN.includes(c.id))
  .sort((a, b) => a.name.localeCompare(b.name));

function change(v: number | null) {
  return (
    <span className={cn(v === null ? "text-muted-foreground" : v >= 0 ? "text-grass" : "text-red")}>
      {signedPct(v)}
    </span>
  );
}

function Rows({ rows, chain, showFails }: { rows: TrendRow[]; chain: string; showFails?: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Pool</TableHead>
          <TableHead className="text-right">Liquidity</TableHead>
          <TableHead className="text-right">Market cap</TableHead>
          <TableHead className="text-right">24h volume</TableHead>
          <TableHead className="text-right">24h trades</TableHead>
          <TableHead className="text-right">Age</TableHead>
          <TableHead className="text-right">1h</TableHead>
          <TableHead className="text-right">24h</TableHead>
          {showFails ? <TableHead>Fails on</TableHead> : null}
          <TableHead className="text-right">
            <span className="sr-only">Action</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.pool}>
            <TableCell className="max-w-[16rem] truncate font-medium" title={r.name}>
              {r.name}
            </TableCell>
            <TableCell className="fig text-right">{usd(r.liq)}</TableCell>
            <TableCell className="fig text-right">{usd(r.mcap)}</TableCell>
            <TableCell className="fig text-right">{usd(r.vol)}</TableCell>
            <TableCell className="fig text-right">{count(r.tx)}</TableCell>
            <TableCell className="fig text-right">{hours(r.ageHours)}</TableCell>
            <TableCell className="fig text-right">{change(r.h1)}</TableCell>
            <TableCell className="fig text-right">{change(r.h24)}</TableCell>
            {showFails ? <TableCell className="text-muted-foreground text-sm">{r.fails.join(", ")}</TableCell> : null}
            <TableCell className="text-right">
              <Link
                href={`/?chain=${chain}&address=${encodeURIComponent(r.token)}`}
                className="border-rule-2 bg-paper-2 text-ink hover:bg-paper-3 inline-flex min-h-8 items-center rounded-md border px-3 text-sm font-medium no-underline"
              >
                Scan
              </Link>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function Trending() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const raw = params.get("chain") ?? "solana";
  const chain = CHAINS[raw]?.gt ? raw : "solana";
  const data = useFetch<{ rows: TrendRow[]; readAt: number }>(`/api/trending?chain=${chain}`);
  const go = (c: string) => router.replace(`${path}?chain=${c}`, { scroll: false });

  const pass = data.status === "ready" ? data.data.rows.filter((r) => !r.fails.length) : [];
  const fail = data.status === "ready" ? data.data.rows.filter((r) => r.fails.length) : [];

  return (
    <div className="space-y-8 pt-10">
      <header className="max-w-[65ch]">
        <h1 className="text-[clamp(2rem,1.5rem+2vw,3rem)] leading-tight">Trending shortlist</h1>
        <p className="text-ink-2 mt-3 text-[17px]">
          GeckoTerminal&apos;s trending pools, run through plain filters: liquidity of {usd(FILTERS.minLiq)} or more,
          market cap of {usd(FILTERS.minMcap)} or more, between {FILTERS.minAgeHours} hours and{" "}
          {Math.round(FILTERS.maxAgeHours / 24)} days old, {FILTERS.minTx} or more trades and {usd(FILTERS.minVol)} or
          more volume in a day. Passing is a reason to scan, not to buy.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={MAIN.includes(chain) ? chain : ""} onValueChange={go}>
          <TabsList aria-label="Chain">
            {MAIN.map((c) => (
              <TabsTrigger key={c} value={c} data-command={`Trending on ${chainInfo(c).name}`}>
                {chainInfo(c).name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <label className="text-muted-foreground flex items-center gap-2 text-sm">
          More chains
          <select
            value={MAIN.includes(chain) ? "" : chain}
            onChange={(e) => e.target.value && go(e.target.value)}
            className="border-input bg-paper-2 text-ink focus-visible:outline-focus h-10 rounded-md border px-3 text-[15px] focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
          >
            <option value="">Pick one</option>
            {MORE.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {data.status === "loading" || data.status === "idle" ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : data.status === "error" ? (
        <ErrorNote onRetry={data.retry}>Not checked. {data.error}</ErrorNote>
      ) : (
        <>
          <section aria-labelledby="pass-title" className="panel sweep fx-edge space-y-3">
            <SectionHead title={`Passes every filter: ${pass.length}`} id="pass-title">
              Read {ago(data.data.readAt)} from{" "}
              <SourceLink
                source={{ label: "GeckoTerminal", url: `https://www.geckoterminal.com/${chainInfo(chain).gt}/pools` }}
              />
            </SectionHead>
            {pass.length ? (
              <Rows rows={pass} chain={chain} />
            ) : (
              <NotChecked checked>
                None of the {data.data.rows.length} trending pools on {chainInfo(chain).name} pass right now.
              </NotChecked>
            )}
          </section>
          {fail.length ? (
            <section aria-labelledby="fail-title" className="panel sweep fx-edge space-y-3">
              <SectionHead title={`Filtered out: ${fail.length}`} id="fail-title">
                A missing value fails its filter
              </SectionHead>
              <Rows rows={fail} chain={chain} showFails />
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
