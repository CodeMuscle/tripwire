"use client";

import { Check, Copy, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EXPLORER, LINKS } from "@/lib/chains";
import { ENGINE_KEYS } from "@/lib/engines/core";
import { ago } from "@/lib/format";
import type { Engine, Report } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SourceLink } from "./bits";

const TIER_BADGE = { green: "green", amber: "amber", red: "red" } as const;

function scoreTone(s: number | null) {
  if (s === null) return "text-muted-foreground";
  return s >= 75 ? "text-grass" : s >= 50 ? "text-amber-ink" : "text-red";
}

function barTone(s: number) {
  return s >= 75 ? "bg-grass" : s >= 50 ? "bg-amber-ink" : "bg-red";
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={done ? "Copied" : label}
      data-command={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          // Clipboard blocked: the address is selectable text beside the button.
        }
      }}
    >
      {done ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
    </Button>
  );
}

function EngineRow({ e }: { e: Engine }) {
  return (
    <li className="border-rule grid grid-cols-[minmax(7rem,1fr)_minmax(0,2fr)_3.5rem] items-center gap-3 border-b py-2 last:border-b-0">
      <a href={`#engine-${e.key}`} className="text-ink text-[15px] font-medium no-underline hover:underline">
        {e.name}
        <span className="text-muted-foreground ml-1.5 text-sm font-normal">{e.weight}%</span>
      </a>
      {e.available && e.score !== null ? (
        <div className="bg-paper-3 h-2 overflow-hidden rounded-[2px]" aria-hidden="true">
          <div className={cn("h-full", barTone(e.score))} style={{ width: `${Math.max(2, e.score)}%` }} />
        </div>
      ) : (
        <p className="text-muted-foreground truncate text-sm" title={e.note}>
          Not checked
        </p>
      )}
      <p className={cn("fig text-right text-[15px]", scoreTone(e.available ? e.score : null))}>
        {e.available && e.score !== null ? e.score : "n/a"}
        {e.critical ? <span className="sr-only"> (critical)</span> : null}
      </p>
    </li>
  );
}

function useNow(every = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

export function Record({
  report,
  refreshing,
  refreshError,
  nextAt,
  onRefresh,
}: {
  report: Report;
  refreshing: boolean;
  refreshError: string | null;
  nextAt: number | null;
  onRefresh: () => void;
}) {
  const now = useNow();
  const m = report.market;
  const engines = ENGINE_KEYS.map((k) => report.engines[k]);
  const scored = engines.filter((e) => e.available).length;
  const wait = nextAt ? Math.max(0, Math.ceil((nextAt - now) / 1000)) : null;

  return (
    <section
      aria-labelledby="record-title"
      className="notebook shadow-lift ring-rule-2 sweep fx-edge relative rounded-xl p-5 ring-1 sm:p-7"
    >
      <div className="flex flex-wrap items-start gap-4">
        {m?.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={m.imageUrl}
            alt=""
            width={48}
            height={48}
            className="border-rule bg-paper-3 size-12 rounded-md border object-cover"
            onError={(e) => (e.currentTarget.style.display = "none")}
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 id="record-title" className="text-[clamp(1.75rem,1.2rem+2vw,2.5rem)] leading-tight">
            {m ? m.name : "Unknown token"}
            {m ? <span className="text-muted-foreground ml-2">${m.symbol}</span> : null}
          </h1>
          <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <Badge>{report.chainName}</Badge>
            <span className="fig text-ink-2 [overflow-wrap:anywhere]">{report.address}</span>
            <CopyButton text={report.address} label="Copy contract address" />
            {EXPLORER.address(report.chain, report.address) ? (
              <SourceLink source={{ label: "Explorer", url: EXPLORER.address(report.chain, report.address)! }} />
            ) : null}
            {m ? <SourceLink source={{ label: "DexScreener", url: LINKS.dex(report.chain, m.main.pair) }} /> : null}
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <p className="flex items-baseline gap-2">
            <span
              className={cn(
                "fig text-[clamp(3.5rem,2.5rem+4vw,5.5rem)] leading-none font-medium",
                scoreTone(report.score),
              )}
            >
              {report.score ?? "n/a"}
            </span>
            {report.score !== null ? <span className="text-muted-foreground text-lg">of 100</span> : null}
          </p>
          <p className="mt-3 flex flex-wrap items-center gap-2">
            {report.tier ? (
              <Badge variant={TIER_BADGE[report.tier.key]} className="text-[15px]">
                {report.tier.label}
              </Badge>
            ) : (
              <Badge>Not scored</Badge>
            )}
            <span className="text-muted-foreground text-sm">
              Scored from {scored} of {engines.length} engines
            </span>
          </p>
          <p className="text-ink-2 mt-3 max-w-[60ch] text-[17px] leading-relaxed">{report.summary}</p>
          {report.capped ? (
            <p className="text-muted-foreground mt-2 max-w-[60ch] text-sm">
              The score is capped: a critical security flag, or no security data at all, holds it down whatever the
              other engines say.
            </p>
          ) : null}
          <p className="text-muted-foreground mt-2 text-sm">
            Higher is safer. A high score is not a promise: it means Tripwire found fewer traps.
          </p>
        </div>

        <div>
          <h2 className="sr-only">Engine scores</h2>
          <ul>
            {engines.map((e) => (
              <EngineRow key={e.key} e={e} />
            ))}
          </ul>
          {report.gate.length ? (
            <div className="mt-4">
              <h3 className="text-base">Gates before any buy</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {report.gate.map((g) => (
                  <li key={g.name}>
                    <Badge variant={g.pass === null ? "default" : g.pass ? "green" : "red"}>
                      {g.pass === null ? "Not checked" : g.pass ? "Pass" : "Fail"}: {g.name}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>

      <div
        className="border-rule text-muted-foreground mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4 text-sm"
        aria-live="polite"
      >
        <span>Read {ago(report.readAt, now)}</span>
        {refreshing ? (
          <span>Refreshing</span>
        ) : wait !== null ? (
          <span>Next refresh in {wait}s</span>
        ) : (
          <span>Auto refresh is off</span>
        )}
        {refreshError ? (
          <span className="text-red">Last refresh failed: {refreshError}. Showing the previous read.</span>
        ) : null}
        <Button
          variant="secondary"
          size="sm"
          className="ml-auto"
          onClick={onRefresh}
          disabled={refreshing}
          data-command="Rescan this token now"
        >
          <RefreshCw className={cn("size-4", refreshing && "animate-spin")} aria-hidden="true" />
          Refresh now
        </Button>
      </div>
    </section>
  );
}
