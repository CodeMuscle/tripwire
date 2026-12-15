"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EXPLORER } from "@/lib/chains";
import { TRADE_FETCH_MIN_USD } from "@/lib/engines/whales";
import { ago, pct, short, usd } from "@/lib/format";
import type { Report } from "@/lib/types";
import { addWallet, findWallet, type Wallet } from "@/lib/wallets";
import { useSettings } from "@/hooks/settings";
import { useWallets, walletStore } from "@/hooks/wallets";
import { NotChecked, SectionHead, SourceLink } from "./bits";

function AddressCell({ chain, address }: { chain: string; address: string }) {
  const url = EXPLORER.address(chain, address);
  return url ? (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="fig text-ink-2 decoration-rule hover:decoration-ink underline underline-offset-2"
      title={address}
    >
      {short(address)}
      <span className="sr-only"> (opens the explorer in a new tab)</span>
    </a>
  ) : (
    <span className="fig text-ink-2" title={address}>
      {short(address)}
    </span>
  );
}

function TrackCell({ chain, address, tracked }: { chain: string; address: string; tracked: Wallet | undefined }) {
  if (tracked)
    return (
      <Badge variant={tracked.tag === "Other" ? "default" : "signal"} title={`${tracked.tag} on your list`}>
        {tracked.label}
      </Badge>
    );
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() =>
        walletStore.set((list) => {
          const r = addWallet(list, { address, chain, tag: "Whale" });
          return r.ok ? r.list : list;
        })
      }
      aria-label={`Track wallet ${short(address)}`}
    >
      Track
    </Button>
  );
}

export function HoldersView({ report }: { report: Report }) {
  const wallets = useWallets();
  const h = report.holders;
  return (
    <section aria-labelledby="holders-title" className="panel sweep fx-edge space-y-3">
      <SectionHead title="Top holders" id="holders-title">
        {h ? <SourceLink source={h.source} /> : null}
      </SectionHead>
      {!h || !h.list.length ? (
        <NotChecked>{report.engines.holders.note || "No source returned a holder list for this token."}</NotChecked>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10 text-right">#</TableHead>
              <TableHead>Wallet</TableHead>
              <TableHead className="text-right">Share</TableHead>
              <TableHead>Notes</TableHead>
              <TableHead className="text-right">Your list</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {h.list.map((x, i) => (
              <TableRow key={x.address}>
                <TableCell className="fig text-muted-foreground text-right">{i + 1}</TableCell>
                <TableCell>
                  <AddressCell chain={report.chain} address={x.address} />
                </TableCell>
                <TableCell className="fig text-right">{pct(x.pct, 2)}</TableCell>
                <TableCell>
                  <span className="flex flex-wrap gap-1">
                    {x.insider ? <Badge variant="red">Insider</Badge> : null}
                    {x.contract ? <Badge>Contract or pool</Badge> : null}
                  </span>
                </TableCell>
                <TableCell className="text-right">
                  <TrackCell
                    chain={report.chain}
                    address={x.address}
                    tracked={findWallet(wallets, report.chain, x.address)}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}

export function WhalesView({ report }: { report: Report }) {
  const wallets = useWallets();
  const settings = useSettings();
  const [side, setSide] = useState<"all" | "buy" | "sell">("all");
  const w = report.whales;
  const min = Math.max(settings.minUsd, TRADE_FETCH_MIN_USD);

  const rows = useMemo(
    () => (w ? w.trades.filter((t) => t.usd >= min && (side === "all" || t.side === side)) : []),
    [w, min, side],
  );

  // Two or more of your wallets buying this coin is the convergence signal.
  const buyers = useMemo(() => {
    const seen = new Map<string, Wallet>();
    for (const t of w?.trades ?? []) {
      if (t.side !== "buy") continue;
      const tracked = findWallet(wallets, report.chain, t.wallet);
      if (tracked) seen.set(`${tracked.chain}:${tracked.address}`, tracked);
    }
    return [...seen.values()];
  }, [w, wallets, report.chain]);

  return (
    <section aria-labelledby="whales-title" className="panel sweep fx-edge space-y-3">
      <SectionHead title="Whale trades, last 24 hours" id="whales-title">
        {w ? <SourceLink source={w.source} /> : null}
      </SectionHead>
      {buyers.length >= 2 ? (
        <p className="bg-signal text-signal-ink rounded-md px-3 py-2 text-[15px] font-medium" role="status">
          {buyers.length} wallets on your list bought this coin: {buyers.map((b) => b.label).join(", ")}
        </p>
      ) : buyers.length === 1 ? (
        <p className="text-ink-2 text-[15px]">One wallet on your list bought this coin: {buyers[0].label}.</p>
      ) : null}
      {!w ? (
        <NotChecked checked={report.engines.whales.note.startsWith("Checked")}>
          {report.engines.whales.note || "GeckoTerminal did not return trades for the main pool."}
        </NotChecked>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Show trades"
              className="border-rule bg-paper-2 flex gap-1 rounded-md border p-1"
            >
              {(["all", "buy", "sell"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={side === s}
                  onClick={() => setSide(s)}
                  className="text-muted-foreground hover:text-ink aria-pressed:bg-signal aria-pressed:text-signal-ink min-h-8 rounded-[4px] px-3 text-sm font-medium"
                >
                  {s === "all" ? "All" : s === "buy" ? "Buys" : "Sells"}
                </button>
              ))}
            </div>
            <p className="text-muted-foreground text-sm">
              Trades of {usd(min)} or more.{" "}
              <Link href="/settings" className="text-ink-2">
                Change the size
              </Link>
            </p>
          </div>
          {rows.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Side</TableHead>
                  <TableHead className="text-right">Size</TableHead>
                  <TableHead>Wallet</TableHead>
                  <TableHead>Transaction</TableHead>
                  <TableHead className="text-right">Your list</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.slice(0, 60).map((t) => {
                  const tx = EXPLORER.tx(report.chain, t.tx);
                  return (
                    <TableRow key={`${t.tx}:${t.wallet}:${t.side}`}>
                      <TableCell className="text-muted-foreground">{ago(t.time)}</TableCell>
                      <TableCell>
                        <Badge variant={t.side === "buy" ? "green" : "red"}>{t.side === "buy" ? "Buy" : "Sell"}</Badge>
                      </TableCell>
                      <TableCell className="fig text-right">{usd(t.usd)}</TableCell>
                      <TableCell>
                        <AddressCell chain={report.chain} address={t.wallet} />
                      </TableCell>
                      <TableCell>
                        {tx ? (
                          <a
                            href={tx}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="fig text-ink-2 decoration-rule underline underline-offset-2"
                          >
                            {short(t.tx)}
                            <span className="sr-only"> (opens the explorer in a new tab)</span>
                          </a>
                        ) : (
                          <span className="fig">{short(t.tx)}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <TrackCell
                          chain={report.chain}
                          address={t.wallet}
                          tracked={findWallet(wallets, report.chain, t.wallet)}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <p className="border-rule text-muted-foreground rounded-md border border-dashed px-3 py-2 text-sm">
              Checked: no {side === "all" ? "trades" : side === "buy" ? "buys" : "sells"} of {usd(min)} or more in the
              main pool&apos;s recent trades.
            </p>
          )}
        </>
      )}
    </section>
  );
}
