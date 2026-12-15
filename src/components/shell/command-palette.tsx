"use client";

import { ArrowRight, Command, CornerDownLeft, Hash, Monitor, Moon, Palette, Search, Sun, Zap } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { setLook, setMode } from "@/hooks/theme";
import { detect } from "@/lib/chains";
import { cn } from "@/lib/utils";

/**
 * The command palette. It drops from under the navbar and stays there while open. What it lists
 * depends on where you are: the section in view comes first, then the actions inside it (any
 * element in <main> with a data-command label), then the rest of the page, then other pages.
 */

type Group = "Scan" | "You are here" | "On this page" | "Go to" | "Appearance";
interface Item {
  id: string;
  group: Group;
  label: string;
  hint?: string;
  icon: typeof Hash;
  run: () => void;
}

const PAGES = [
  { href: "/", label: "Scan a token" },
  { href: "/trending", label: "Trending shortlist" },
  { href: "/wallets", label: "Whale and KOL wallets" },
  { href: "/settings", label: "Settings" },
];

let lastPointer: { x: number; y: number } | null = null;
if (typeof window !== "undefined") {
  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "mouse") lastPointer = { x: e.clientX, y: e.clientY };
    },
    { passive: true },
  );
}

const navH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 64;
const smooth = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

function headingOf(sec: Element): HTMLElement | null {
  const id = sec.getAttribute("aria-labelledby");
  return id ? document.getElementById(id) : null;
}

function goToSection(sec: HTMLElement) {
  sec.scrollIntoView({ behavior: smooth(), block: "start" });
  const h = headingOf(sec);
  if (h) {
    if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
    h.focus({ preventScroll: true });
  }
}

/** Reads the page as it is right now: its sections, the one in view and the actions in each. */
function snapshot(): { here: Item[]; page: Item[] } {
  const main = document.getElementById("main");
  if (!main) return { here: [], page: [] };
  const secs = [...main.querySelectorAll<HTMLElement>("section[aria-labelledby]")].filter((s) => headingOf(s));
  // Where the reader is: the section under the pointer if it is on screen, else the deepest
  // section crossing the reading line just under the navbar, leftmost first (side-by-side panels).
  const line = navH() + 48;
  const hit = (s: HTMLElement, x: number | null, y: number) => {
    const r = s.getBoundingClientRect();
    return r.top <= y && r.bottom >= y && (x === null || (r.left <= x && r.right >= x));
  };
  const deepest = (list: HTMLElement[]) =>
    list
      .filter((s) => !list.some((o) => o !== s && s.contains(o)))
      .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)[0];
  const ptr = lastPointer && lastPointer.y > navH() && lastPointer.y < window.innerHeight ? lastPointer : null;
  let current =
    (ptr && deepest(secs.filter((s) => hit(s, ptr.x, ptr.y)))) ?? deepest(secs.filter((s) => hit(s, null, line)));
  if (!current) {
    // Between sections: the last one that has started above the line.
    current = [...secs].reverse().find((s) => s.getBoundingClientRect().top <= line) ?? secs[0];
  }
  const cur = current ? secs.indexOf(current) : -1;

  const actions = [...main.querySelectorAll<HTMLElement>("[data-command]")].filter(
    (el) => !el.closest("[hidden]") && !(el as HTMLButtonElement).disabled && el.getClientRects().length,
  );
  const sectionIndex = (el: Element) => {
    let best = -1;
    secs.forEach((s, i) => {
      if (s.contains(el)) best = i;
    });
    return best;
  };

  const here: Item[] = [];
  const page: Item[] = [];
  const actionItem = (el: HTMLElement, group: Group): Item => ({
    id: `act:${el.dataset.command}:${here.length + page.length}`,
    group,
    label: el.dataset.command ?? "",
    hint: el.dataset.commandHint,
    icon: Zap,
    run: () => {
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
        el.scrollIntoView({ behavior: smooth(), block: "center" });
        el.focus({ preventScroll: true });
      } else el.click();
    },
  });

  if (current) {
    here.push({
      id: "sec:current",
      group: "You are here",
      label: headingOf(current)?.textContent?.trim() ?? "This section",
      hint: "Back to the top of it",
      icon: Hash,
      run: () => goToSection(current),
    });
  }
  // Actions nearest the reader first: in the current section, then by distance from it.
  const ranked = actions.map((el) => ({ el, d: Math.abs(sectionIndex(el) - cur) })).sort((a, b) => a.d - b.d);
  // One entry per label, the nearest copy (a report links DexScreener from several sections).
  const seen = new Set<string>();
  for (const { el, d } of ranked) {
    const label = el.dataset.command ?? "";
    if (seen.has(label)) continue;
    seen.add(label);
    const inCurrent = Boolean(current && (current.contains(el) || d === 0));
    const item = actionItem(el, inCurrent ? "You are here" : "On this page");
    if (!inCurrent) {
      const home = secs[sectionIndex(el)];
      const where = home ? headingOf(home)?.textContent?.trim() : null;
      if (where) item.hint = item.hint ? `${where} · ${item.hint}` : where;
    }
    (inCurrent ? here : page).push(item);
  }
  // Then the other sections, those below first, as you read on.
  const order = [...secs.keys()]
    .filter((i) => i !== cur)
    .sort((a, b) => {
      const da = a > cur ? a - cur : secs.length + (cur - a);
      const db = b > cur ? b - cur : secs.length + (cur - b);
      return da - db;
    });
  for (const i of order) {
    const s = secs[i];
    page.push({
      id: `sec:${i}`,
      group: "On this page",
      label: headingOf(s)?.textContent?.trim() ?? "Section",
      hint: i > cur ? "Below" : "Above",
      icon: Hash,
      run: () => goToSection(s),
    });
  }
  return { here, page };
}

function matches(label: string, q: string): boolean {
  if (!q) return true;
  const l = label.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => l.includes(w));
}

export function CommandPalette() {
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [ctx, setCtx] = useState<{ here: Item[]; page: Item[] }>({ here: [], page: [] });
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLElement | null>(null);
  const listId = useId();
  const [mac, setMac] = useState(false);

  const show = useCallback(() => {
    back.current = document.activeElement as HTMLElement | null;
    setCtx(snapshot());
    setQ("");
    setActive(0);
    setOpen(true);
  }, []);
  const hide = useCallback((restore = true) => {
    setOpen(false);
    if (restore) back.current?.focus?.({ preventScroll: true });
  }, []);

  // Ctrl K or Cmd K anywhere; "/" when not typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]");
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (open) hide();
        else show();
      } else if (e.key === "/" && !typing && !open) {
        e.preventDefault();
        show();
      }
    };
    const onOpen = () => show();
    window.addEventListener("keydown", onKey);
    window.addEventListener("tripwire:palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("tripwire:palette", onOpen);
    };
  }, [open, show, hide]);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)));
    return () => cancelAnimationFrame(id);
  }, []);

  const items = useMemo(() => {
    const out: Item[] = [];
    const t = q.trim();
    if (t && detect(t).kind !== "unknown") {
      out.push({
        id: "scan",
        group: "Scan",
        label: `Scan ${t.length > 28 ? `${t.slice(0, 12)}…${t.slice(-8)}` : t}`,
        hint: "Find the chain and score it",
        icon: Search,
        run: () => router.push(`/?q=${encodeURIComponent(t)}`),
      });
    }
    out.push(...ctx.here.filter((i) => matches(i.label, t)));
    out.push(...ctx.page.filter((i) => matches(i.label, t)));
    for (const p of PAGES) {
      const on = p.href === "/" ? path === "/" : path.startsWith(p.href);
      if (on || !matches(p.label, t)) continue;
      out.push({
        id: `go:${p.href}`,
        group: "Go to",
        label: p.label,
        icon: ArrowRight,
        run: () => router.push(p.href),
      });
    }
    const looks: Item[] = [
      {
        id: "m:system",
        group: "Appearance",
        label: "Colour mode: System",
        icon: Monitor,
        run: () => setMode("system"),
      },
      { id: "m:light", group: "Appearance", label: "Colour mode: Light", icon: Sun, run: () => setMode("light") },
      { id: "m:dark", group: "Appearance", label: "Colour mode: Dark", icon: Moon, run: () => setMode("dark") },
      { id: "l:console", group: "Appearance", label: "Look: Console", icon: Palette, run: () => setLook("console") },
      { id: "l:vantage", group: "Appearance", label: "Look: Vantage", icon: Palette, run: () => setLook("vantage") },
    ];
    out.push(...looks.filter((i) => matches(i.label, t)));
    return out;
  }, [q, ctx, path, router]);

  const pick = (i: Item | undefined) => {
    if (!i) return;
    // Moving focus to the target is the point of most items, so do not restore it.
    hide(false);
    requestAnimationFrame(() => i.run());
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (items.length ? (a + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (items.length ? (a - 1 + items.length) % items.length : 0));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(Math.max(0, items.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(items[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      hide();
    } else if (e.key === "Tab") {
      // Keep focus in the palette while it is open.
      e.preventDefault();
    }
  };

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-keyshortcuts="Control+K Meta+K"
        className="border-rule bg-paper-3 text-muted-foreground hover:text-ink hover:border-rule-2 inline-flex h-9 items-center gap-2 rounded-md border px-2.5 text-sm transition-colors duration-[var(--dur-micro)]"
      >
        <Command className="size-4" aria-hidden="true" />
        <span className="sr-only lg:not-sr-only">Jump or scan</span>
        <kbd className="fig border-rule bg-paper-2 hidden rounded border px-1.5 text-[11px] sm:inline">
          {mac ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>
      {open ? (
        <div className="fixed inset-x-0 top-[var(--nav-h)] bottom-0 z-[250]">
          <div
            className="animate-in fade-in-0 absolute inset-0 bg-[var(--color-scrim)]"
            onClick={() => hide()}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            className="panel shadow-lift sweep animate-in slide-in-from-top-2 fade-in-0 relative mx-auto mt-0 w-[min(720px,calc(100%-1.5rem))] rounded-t-none border-t-0 !p-0 duration-200"
          >
            <div className="border-rule flex items-center gap-2 border-b px-4">
              <Search className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
              <input
                ref={input}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKeyDown}
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={items[active] ? `${listId}-${active}` : undefined}
                aria-autocomplete="list"
                aria-label="Search actions, sections and pages, or paste a contract to scan"
                placeholder="Search here, or paste a contract or $TICKER"
                spellCheck={false}
                autoComplete="off"
                className="text-ink placeholder:text-muted-foreground h-12 w-full bg-transparent text-[15px] outline-none"
              />
              <kbd className="fig border-rule text-muted-foreground rounded border px-1.5 text-[11px]">Esc</kbd>
            </div>
            <ul
              id={listId}
              role="listbox"
              aria-label="Results"
              className="max-h-[min(60vh,440px)] overflow-y-auto p-1.5"
            >
              {items.length === 0 ? (
                <li className="text-muted-foreground px-3 py-6 text-center text-sm">
                  Nothing here matches &ldquo;{q}&rdquo;. Paste a contract address or a $TICKER to scan it.
                </li>
              ) : null}
              {items.map((it, i) => {
                const head = i === 0 || items[i - 1].group !== it.group;
                const Icon = it.icon;
                return (
                  <li key={it.id} role="presentation">
                    {head ? (
                      <p
                        role="presentation"
                        className="text-muted-foreground px-2.5 pt-2.5 pb-1 text-[11px] font-medium tracking-[0.08em] uppercase"
                      >
                        {it.group}
                      </p>
                    ) : null}
                    <div
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={i === active}
                      onMouseMove={() => i !== active && setActive(i)}
                      onClick={() => pick(it)}
                      className={cn(
                        "flex min-h-10 cursor-pointer items-center gap-3 rounded-[var(--radius-pill)] px-2.5 text-[15px]",
                        i === active ? "bg-signal-soft text-ink" : "text-ink-2",
                      )}
                    >
                      <Icon className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{it.label}</span>
                      {it.hint ? (
                        <span className="text-muted-foreground ml-auto shrink-0 text-xs">{it.hint}</span>
                      ) : null}
                      {i === active ? (
                        <CornerDownLeft
                          className={cn("text-muted-foreground size-3.5 shrink-0", it.hint ? "" : "ml-auto")}
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="border-rule text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 border-t px-4 py-2 text-xs">
              <span>↑ ↓ to move</span>
              <span>Enter to run</span>
              <span>Esc to close</span>
              <span className="ml-auto">Opens on the section you are reading</span>
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
