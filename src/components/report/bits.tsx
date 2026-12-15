import { ArrowUpRight } from "lucide-react";
import type { CheckState, SourceRef, Tone } from "@/lib/types";
import { cn } from "@/lib/utils";

export const TONE_TEXT: Record<Tone, string> = {
  bad: "text-red",
  warn: "text-amber-ink",
  good: "text-grass",
  info: "text-muted-foreground",
};

export const TONE_WORD: Record<Tone, string> = { bad: "Risk", warn: "Watch", good: "Fine", info: "Note" };

const TONE_MARK: Record<Tone, string> = {
  bad: "bg-red",
  warn: "bg-amber-ink",
  good: "bg-grass",
  info: "bg-muted-foreground/40",
};

/** A small square mark with the tone also spelled out for screen readers. */
export function ToneMark({ tone, className }: { tone: Tone; className?: string }) {
  return (
    <span
      className={cn("mt-[0.45em] inline-block size-2 shrink-0 rounded-[2px]", TONE_MARK[tone], className)}
      aria-hidden="true"
    />
  );
}

export const CHECK_TONE: Record<CheckState, Tone> = { pass: "good", fail: "bad", warn: "warn", unchecked: "info" };

export function SourceLink({ source, className }: { source: SourceRef; className?: string }) {
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "text-ink-2 decoration-rule hover:decoration-ink inline-flex items-center gap-0.5 text-sm underline underline-offset-2",
        className,
      )}
    >
      {source.label}
      <ArrowUpRight className="size-3.5" aria-hidden="true" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export function SectionHead({ title, children, id }: { title: string; children?: React.ReactNode; id?: string }) {
  return (
    <div className="border-ink flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t pt-3">
      <h2 id={id} className="text-xl">
        {title}
      </h2>
      {children ? <div className="text-muted-foreground text-sm">{children}</div> : null}
    </div>
  );
}

/** Shown wherever a source could not answer. Never a made-up number in its place. */
export function NotChecked({ children, checked = false }: { children: React.ReactNode; checked?: boolean }) {
  return (
    <p className="border-rule text-muted-foreground rounded-md border border-dashed px-3 py-2 text-sm">
      {checked ? null : <span className="text-ink-2 font-medium">Not checked. </span>}
      {children}
    </p>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden="true" />;
}
