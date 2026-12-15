"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./command-palette";
import { ThemeToggle } from "./theme-toggle";

const LINKS = [
  { href: "/", label: "Scan" },
  { href: "/trending", label: "Trending" },
  { href: "/wallets", label: "Wallets" },
  { href: "/settings", label: "Settings" },
];

export function TopBar() {
  const path = usePathname();
  return (
    <header className="border-rule bg-paper/90 sticky top-0 z-[300] border-b backdrop-blur-md">
      <a
        href="#main"
        className="focus:bg-paper-2 sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:z-10 focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <nav
        aria-label="Main"
        className="mx-auto flex h-[var(--nav-h)] w-full max-w-[1280px] items-center gap-3 px-4 sm:gap-6 sm:px-6 lg:px-10"
      >
        <Link
          href="/"
          aria-label="Tripwire, home"
          className="font-display inline-flex items-center gap-2 text-[21px] font-semibold tracking-[-0.03em] no-underline"
        >
          <span aria-hidden="true" className="bg-signal inline-block h-2.5 w-2.5 rotate-45 rounded-[2px]" />
          Tripwire
        </Link>
        <ul className="flex items-center gap-1 overflow-x-auto">
          {LINKS.map((l) => {
            const on = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "hover:bg-paper-3 inline-flex min-h-11 items-center rounded-md px-3 text-[15px] font-medium no-underline transition-colors duration-[var(--dur-micro)]",
                    on ? "bg-paper-3 text-ink shadow-[inset_0_-2px_0_var(--color-signal)]" : "text-muted-foreground",
                  )}
                >
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <CommandPalette />
          <ThemeToggle />
        </div>
      </nav>
    </header>
  );
}
