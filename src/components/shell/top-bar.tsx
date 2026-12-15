"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Scan" },
  { href: "/trending", label: "Trending" },
  { href: "/wallets", label: "Wallets" },
  { href: "/settings", label: "Settings" },
];

export function TopBar() {
  const path = usePathname();
  return (
    <header className="border-ink bg-paper/95 sticky top-0 z-[300] border-b backdrop-blur-sm">
      <a
        href="#main"
        className="focus:bg-paper-2 sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:z-10 focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <nav
        aria-label="Main"
        className="mx-auto flex h-16 w-full max-w-[1280px] items-center gap-6 px-4 sm:px-6 lg:px-10"
      >
        <Link
          href="/"
          aria-label="Tripwire, home"
          className="font-display text-[22px] font-semibold tracking-[-0.035em] no-underline"
        >
          Tripwire
        </Link>
        <ul className="ml-auto flex items-center gap-1 overflow-x-auto">
          {LINKS.map((l) => {
            const on = l.href === "/" ? path === "/" : path.startsWith(l.href);
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "hover:bg-paper-3 inline-flex min-h-11 items-center rounded-md px-3 text-[15px] font-medium no-underline transition-colors duration-[var(--dur-micro)]",
                    on ? "bg-paper-3 text-ink" : "text-muted-foreground",
                  )}
                >
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
