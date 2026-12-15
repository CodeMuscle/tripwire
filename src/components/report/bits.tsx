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
      data-command={`Open ${source.label}`}
      data-command-hint="New tab"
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
    <div className="border-rule flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b pb-3">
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

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={cn("skeleton", className)} style={style} aria-hidden="true" />;
}

/** A source or request failed. Says what failed, in plain words, and offers one way forward. */
export function ErrorNote({ children, onRetry }: { children: React.ReactNode; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="border-red/30 bg-red-soft text-red flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border px-3 py-2 text-[15px]"
    >
      <p className="min-w-0 flex-1">{children}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="border-red/40 hover:bg-red/10 text-red inline-flex min-h-8 cursor-pointer items-center rounded-md border px-3 text-sm font-medium"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
