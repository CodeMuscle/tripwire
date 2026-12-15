"use client";

import Link from "next/link";
import { useRef, useSyncExternalStore } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AI_MODEL, type AiVerdict } from "@/lib/ai";
import { runAiRead } from "@/lib/ai-client";
import { hostOf } from "@/lib/format";
import type { Report } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAiKey } from "@/hooks/settings";
import { CHECK_TONE, SectionHead, SourceLink, TONE_TEXT, ToneMark } from "./bits";

type AiState =
  | { status: "idle" }
  | { status: "running"; step: string }
  | { status: "error"; error: string }
  | { status: "done"; verdict: AiVerdict; usage: string; at: number };

/** AI reads survive the 60-second rescans and moving between tokens, for this tab only. */
const reads = new Map<string, AiState>();
const subs = new Set<() => void>();
const aiStore = {
  get: (k: string) => reads.get(k) ?? IDLE,
  set(k: string, s: AiState) {
    reads.set(k, s);
    subs.forEach((f) => f());
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};
const IDLE: AiState = { status: "idle" };

function AiRead({ report }: { report: Report }) {
  const key = useAiKey();
  const id = `${report.chain}:${report.address}`;
  const state = useSyncExternalStore(
    aiStore.subscribe,
    () => aiStore.get(id),
    () => IDLE,
  );
  const ctl = useRef<AbortController | null>(null);

  const run = async () => {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    aiStore.set(id, { status: "running", step: "Sending the report to Claude" });
    const out = await runAiRead(key, report, (step) => aiStore.set(id, { status: "running", step }), c.signal);
    if (c.signal.aborted) {
      aiStore.set(id, { status: "idle" });
      return;
    }
    aiStore.set(
      id,
      out.ok
        ? { status: "done", verdict: out.verdict, usage: out.usage, at: Date.now() }
        : { status: "error", error: out.error },
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="text-lg">AI read of the story</h3>
        <p className="text-muted-foreground text-sm">Not part of the score</p>
      </div>
      {!key ? (
        <p className="text-ink-2 max-w-[65ch] text-[15px]">
          Claude can search the web and read the project&apos;s pages to judge whether there is a product behind the
          ticker. It runs from your browser with your own Anthropic key, billed to you, usually a few cents a read.{" "}
          <Link href="/settings" className="text-ink font-medium">
            Add your key in Settings
          </Link>
        </p>
      ) : state.status === "running" ? (
        <div className="flex flex-wrap items-center gap-3" aria-live="polite">
          <span className="bg-signal inline-block size-3 animate-pulse rounded-full" aria-hidden="true" />
          <p className="text-ink-2 text-[15px]">{state.step}</p>
          <Button variant="ghost" size="sm" onClick={() => ctl.current?.abort()}>
            Stop
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {state.status === "error" ? (
            <p role="alert" className="bg-red-soft text-red rounded-md px-3 py-2 text-[15px]">
              {state.error}
            </p>
          ) : null}
          {state.status === "done" ? <Verdict v={state.verdict} usage={state.usage} /> : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant={state.status === "done" ? "secondary" : "primary"}
              onClick={run}
              data-command={state.status === "done" ? "Run the AI read again" : "Run the AI read"}
            >
              {state.status === "done" ? "Run it again" : "Run AI read"}
            </Button>
            <p className="text-muted-foreground text-sm">
              Uses {AI_MODEL} with web search. Your key goes from this browser to api.anthropic.com only.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

const ORIGINALITY: Record<AiVerdict["originality"], string> = {
  original: "Original idea",
  derivative: "Derivative",
  copy: "Looks like a copy",
  unclear: "Originality unclear",
};

function Verdict({ v, usage }: { v: AiVerdict; usage: string }) {
  return (
    <div className="border-rule-2 space-y-3 border-l-2 pl-4">
      <p className="flex flex-wrap items-baseline gap-3">
        {v.score !== null ? (
          <span className="fig text-3xl">
            {v.score}
            <span className="text-muted-foreground ml-1 text-base">of 100</span>
          </span>
        ) : null}
        <span className="text-lg font-medium">{v.verdict || "No verdict given"}</span>
      </p>
      <p className="flex flex-wrap gap-2">
        <Badge variant={v.hasProduct === "yes" ? "green" : v.hasProduct === "no" ? "red" : "default"}>
          {v.hasProduct === "yes" ? "Has a product" : v.hasProduct === "no" ? "No product found" : "Product unclear"}
        </Badge>
        <Badge variant={v.originality === "copy" ? "red" : v.originality === "derivative" ? "amber" : "default"}>
          {ORIGINALITY[v.originality]}
        </Badge>
        {v.category ? <Badge>{v.category}</Badge> : null}
      </p>
      {v.story ? <p className="text-ink-2 max-w-[70ch] text-[15px]">{v.story}</p> : null}
      {v.product ? (
        <p className="text-ink-2 max-w-[70ch] text-[15px]">
          <span className="text-ink font-medium">Product: </span>
          {v.product}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { title: "In its favour", list: v.green, tone: "good" as const },
          { title: "Against it", list: v.red, tone: "bad" as const },
        ].map((g) => (
          <div key={g.title}>
            <h4 className="text-[15px] font-medium">{g.title}</h4>
            {g.list.length ? (
              <ul className="mt-1">
                {g.list.map((x, i) => (
                  <li key={i} className="text-ink-2 flex gap-2 py-1 text-[15px]">
                    <ToneMark tone={g.tone} />
                    {x}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground mt-1 text-sm">None given</p>
            )}
          </div>
        ))}
      </div>
      {v.evidence.length ? (
        <div>
          <h4 className="text-[15px] font-medium">Pages it read</h4>
          <ul className="mt-1">
            {v.evidence.map((e, i) => (
              <li key={i} className="text-ink-2 py-1 text-sm">
                {e.claim} {e.url ? <SourceLink source={{ label: hostOf(e.url) ?? "Link", url: e.url }} /> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-muted-foreground text-sm">{usage} An AI read can be wrong: open the pages and check.</p>
    </div>
  );
}

export function NarrativeView({ report }: { report: Report }) {
  const n = report.narrative;
  return (
    <section aria-labelledby="narrative-title" className="panel sweep fx-edge space-y-4">
      <SectionHead title="Story and listing" id="narrative-title">
        Free checks are scored in the narrative engine
      </SectionHead>
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
        <div>
          <ul>
            {n.checks.map((c) => {
              const tone = CHECK_TONE[c.state];
              return (
                <li key={c.key} className="border-rule flex gap-2.5 border-b py-2 last:border-b-0">
                  <ToneMark tone={tone} />
                  <div className="min-w-0">
                    <p className="text-ink text-[15px]">
                      {c.label}:{" "}
                      <span
                        className={cn(
                          c.state === "unchecked" ? "text-muted-foreground" : TONE_TEXT[tone],
                          c.state !== "pass" && "font-medium",
                        )}
                      >
                        {c.text}
                      </span>
                    </p>
                    <p className="text-muted-foreground text-sm [overflow-wrap:anywhere]">
                      {c.evidence} {c.source ? <SourceLink source={c.source} /> : null}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          {n.info.length ? (
            <ul className="mt-3">
              {n.info.map((x, i) => (
                <li key={i} className="text-muted-foreground text-sm">
                  <span className="text-ink-2">{x.text}.</span> {x.evidence}. Shown, not scored.
                </li>
              ))}
            </ul>
          ) : null}
          {n.description ? (
            <blockquote className="border-rule text-ink-2 mt-4 max-w-[65ch] border-l-2 pl-3 text-[15px]">
              {n.description}
              <footer className="text-muted-foreground mt-1 text-sm">The token&apos;s own description</footer>
            </blockquote>
          ) : null}
        </div>
        <AiRead report={report} />
      </div>
    </section>
  );
}
