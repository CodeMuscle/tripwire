"use client";

import { Download, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { NotChecked, SectionHead, Skeleton } from "@/components/report/bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SOLANA_TX_OWN_RPC, SOLANA_TX_SHARED } from "@/lib/activity";
import { evmActivity, pricedEvents, solanaActivity, type WalletRead } from "@/lib/activity-client";
import { chainInfo, EXPLORER } from "@/lib/chains";
import { ago, short, usd } from "@/lib/format";
import {
  activityChains,
  addWallet,
  convergence,
  exportWallets,
  importWallets,
  WALLET_TAGS,
  type Wallet,
  type WalletEvent,
} from "@/lib/wallets";
import { solanaRpcUrl, useSettings } from "@/hooks/settings";
import { useHydrated } from "@/hooks/store";
import { useWallets, walletStore } from "@/hooks/wallets";

const selectCls =
  "h-10 w-full rounded-md border border-input bg-paper-2 px-3 text-[15px] text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus";

function AddForm() {
  const [address, setAddress] = useState("");
  const [label, setLabel] = useState("");
  const [tag, setTag] = useState<string>("Whale");
  const [chain, setChain] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_8rem_10rem_auto] md:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        const r = addWallet(walletStore.get(), { address, label, tag, chain: chain || undefined });
        if (!r.ok) {
          setMsg({ ok: false, text: r.error });
          return;
        }
        walletStore.set(r.list);
        setMsg({ ok: true, text: `Added ${r.wallet.label} on ${chainInfo(r.wallet.chain).name}` });
        setAddress("");
        setLabel("");
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="w-address">Wallet address</Label>
        <Input
          id="w-address"
          data-command="Add a wallet"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          spellCheck={false}
          autoComplete="off"
          className="fig"
          aria-describedby="w-msg"
          aria-invalid={msg && !msg.ok ? true : undefined}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="w-label">Your label</Label>
        <Input
          id="w-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={40}
          autoComplete="off"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="w-tag">Kind</Label>
        <select id="w-tag" value={tag} onChange={(e) => setTag(e.target.value)} className={selectCls}>
          {WALLET_TAGS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="w-chain">Chain</Label>
        <select id="w-chain" value={chain} onChange={(e) => setChain(e.target.value)} className={selectCls}>
          <option value="">From the address</option>
          {activityChains().map((c) => (
            <option key={c} value={c}>
              {chainInfo(c).name}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit">Add wallet</Button>
      <p
        id="w-msg"
        role="status"
        className={`text-sm md:col-span-5 ${msg ? (msg.ok ? "text-grass" : "text-red") : "text-muted-foreground"}`}
      >
        {msg
          ? msg.text
          : "Solana or 0x addresses. A 0x wallet matches on every EVM chain; its activity is read on the chain you pick."}
      </p>
    </form>
  );
}

function ImportExport({ list }: { list: Wallet[] }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const run = (t: string) => {
    const r = importWallets(walletStore.get(), t);
    walletStore.set(r.list);
    setResult(
      `Added ${r.added} wallet${r.added === 1 ? "" : "s"}.` +
        (r.skipped.length
          ? ` Skipped ${r.skipped.length}: ${r.skipped
              .slice(0, 3)
              .map((s) => `${short(s.address) || "blank"} (${s.reason})`)
              .join(", ")}${r.skipped.length > 3 ? " and more" : ""}.`
          : ""),
    );
  };

  return (
    <section aria-labelledby="io-title" className="panel sweep fx-edge space-y-3">
      <SectionHead title="Import and export" id="io-title" />
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          disabled={!list.length}
          data-command="Export the wallet list"
          onClick={() => {
            const blob = new Blob([exportWallets(list)], { type: "application/json" });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = `tripwire-wallets-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(a.href);
          }}
        >
          <Download className="size-4" aria-hidden="true" />
          Export {list.length} as JSON
        </Button>
        <Button variant="secondary" onClick={() => file.current?.click()} data-command="Import wallets from a file">
          <Upload className="size-4" aria-hidden="true" />
          Import a file
        </Button>
        <input
          ref={file}
          type="file"
          accept=".json,.csv,.txt,application/json,text/csv,text/plain"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            if (f.size > 1_000_000) {
              setResult("That file is over 1 MB, too big for a wallet list.");
              return;
            }
            run(await f.text());
            e.target.value = "";
          }}
        />
      </div>
      <form
        className="max-w-3xl space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(text);
          setText("");
        }}
      >
        <Label htmlFor="paste">Or paste a list</Label>
        <textarea
          id="paste"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          spellCheck={false}
          placeholder={"One per line: address, label, kind\nor a Tripwire JSON export"}
          className="fig border-input bg-paper-2 text-ink focus-visible:outline-focus w-full rounded-md border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
        />
        <Button type="submit" variant="secondary" disabled={!text.trim()}>
          Import pasted list
        </Button>
      </form>
      {result ? (
        <p role="status" className="text-ink-2 text-[15px]">
          {result}
        </p>
      ) : null}
    </section>
  );
}

function ListTable({ list }: { list: Wallet[] }) {
  if (!list.length)
    return (
      <p className="border-rule text-ink-2 rounded-md border border-dashed px-3 py-3 text-[15px]">
        Your list is empty. There is no free public list of whale or KOL wallets, so every label here is yours: add
        wallets above, import a list, or press Track on a holder or a whale trade in any scan.
      </p>
    );
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Label</TableHead>
          <TableHead>Kind</TableHead>
          <TableHead>Chain</TableHead>
          <TableHead>Address</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Remove</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {list.map((w) => {
          const url = EXPLORER.address(w.chain, w.address);
          return (
            <TableRow key={`${w.chain}:${w.address}`}>
              <TableCell className="font-medium">{w.label}</TableCell>
              <TableCell>
                <Badge variant={w.tag === "Other" ? "default" : "signal"}>{w.tag}</Badge>
              </TableCell>
              <TableCell>{chainInfo(w.chain).name}</TableCell>
              <TableCell>
                {url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer" className="fig text-ink-2" title={w.address}>
                    {short(w.address)}
                    <span className="sr-only"> (opens the explorer in a new tab)</span>
                  </a>
                ) : (
                  <span className="fig">{short(w.address)}</span>
                )}
              </TableCell>
              <TableCell className="text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove ${w.label}`}
                  onClick={() =>
                    walletStore.set((l) => l.filter((x) => !(x.chain === w.chain && x.address === w.address)))
                  }
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

type ActivityState =
  | { status: "idle" }
  | { status: "loading"; done: number; total: number }
  | { status: "ready"; reads: WalletRead[]; events: WalletEvent[]; at: number };

function Activity({ list }: { list: Wallet[] }) {
  const settings = useSettings();
  const [state, setState] = useState<ActivityState>({ status: "idle" });
  const ctl = useRef<AbortController | null>(null);

  const load = async () => {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    const own = settings.heliusKey.trim() || settings.solanaRpc.trim();
    const rpcUrl = own ? solanaRpcUrl(settings) : null;
    const ws = list.filter((w) => w.chain === "solana" || chainInfo(w.chain).bs);
    let done = 0;
    setState({ status: "loading", done, total: ws.length });
    const reads: WalletRead[] = [];
    // Free endpoints rate limit bursts: one wallet at a time on the shared public RPC, two otherwise.
    let i = 0;
    await Promise.all(
      Array.from({ length: Math.min(rpcUrl ? 2 : 1, ws.length) }, async () => {
        while (i < ws.length && !c.signal.aborted) {
          const w = ws[i++];
          try {
            const events =
              w.chain === "solana" ? await solanaActivity(w, rpcUrl, c.signal) : await evmActivity(w, c.signal);
            reads.push({ wallet: w, events, error: null });
          } catch (e) {
            if ((e as Error).name === "AbortError") return;
            reads.push({ wallet: w, events: [], error: (e as Error).message });
          }
          done++;
          setState({ status: "loading", done, total: ws.length });
        }
      }),
    );
    if (c.signal.aborted) return;
    const events = await pricedEvents(
      reads.flatMap((r) => r.events),
      c.signal,
    );
    if (c.signal.aborted) return;
    setState({ status: "ready", reads, events: events.sort((a, b) => b.time - a.time), at: Date.now() });
  };

  const allFailed = state.status === "ready" && state.reads.length > 0 && state.reads.every((r) => r.error);
  const conv = useMemo(() => (state.status === "ready" ? convergence(state.events) : []), [state]);
  const usable = list.filter((w) => w.chain === "solana" || chainInfo(w.chain).bs).length;

  return (
    <section aria-labelledby="act-title" className="panel sweep fx-edge space-y-4">
      <SectionHead title="Recent activity" id="act-title">
        Read from this browser
      </SectionHead>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          onClick={load}
          disabled={!usable || state.status === "loading"}
          data-command="Read the wallets' recent activity"
        >
          {state.status === "ready" ? "Read again" : "Read recent activity"}
        </Button>
        {state.status === "loading" ? (
          <>
            <p className="text-ink-2 text-[15px]" aria-live="polite">
              Read {state.done} of {state.total} wallets
            </p>
            <Button variant="ghost" size="sm" onClick={() => ctl.current?.abort()}>
              Stop
            </Button>
          </>
        ) : (
          <p className="text-muted-foreground max-w-[70ch] text-sm">
            The last {settings.heliusKey || settings.solanaRpc ? SOLANA_TX_OWN_RPC : SOLANA_TX_SHARED} Solana
            transactions per wallet through{" "}
            {settings.heliusKey
              ? "your Helius key"
              : settings.solanaRpc
                ? "your RPC"
                : "Tripwire's server and the public RPC (add a Helius key in Settings for reliability)"}
            , and the latest token transfers on EVM chains from Blockscout.
          </p>
        )}
      </div>

      {state.status === "loading" ? <Skeleton className="h-40 w-full" /> : null}

      {state.status === "ready" ? (
        <div className="space-y-8">
          <div className="space-y-2">
            <h3 className="text-lg">Bought by two or more of your wallets</h3>
            {conv.length ? (
              <ul className="border-rule-2 border-t">
                {conv.map((c) => (
                  <li
                    key={`${c.chain}:${c.token}`}
                    className="border-rule flex flex-wrap items-center gap-x-4 gap-y-1 border-b py-3"
                  >
                    <Badge variant="signal">{c.wallets.length} wallets</Badge>
                    <span className="font-medium">{c.symbol ? `$${c.symbol}` : short(c.token)}</span>
                    <Badge>{chainInfo(c.chain).name}</Badge>
                    <span className="text-ink-2 text-sm">{c.wallets.map((w) => w.label).join(", ")}</span>
                    <span className="fig text-muted-foreground text-sm">
                      {c.usd ? usd(c.usd) : "n/a"}, last {ago(c.last)}
                    </span>
                    <Link
                      href={`/?chain=${c.chain}&address=${encodeURIComponent(c.token)}`}
                      className="border-rule-2 bg-paper-2 text-ink hover:bg-paper-3 ml-auto inline-flex min-h-8 items-center rounded-md border px-3 text-sm font-medium no-underline"
                    >
                      Scan it
                    </Link>
                  </li>
                ))}
              </ul>
            ) : allFailed ? (
              <NotChecked>No wallet could be read, so there is nothing to compare.</NotChecked>
            ) : (
              <NotChecked checked>None of the coins in this read was bought by two or more of your wallets.</NotChecked>
            )}
          </div>

          {state.reads.some((r) => r.error) ? (
            <ul className="space-y-1">
              {state.reads
                .filter((r) => r.error)
                .map((r) => (
                  <li key={`${r.wallet.chain}:${r.wallet.address}`} className="text-red text-sm">
                    {r.wallet.label}: not checked, {r.error}
                  </li>
                ))}
            </ul>
          ) : null}

          <div className="space-y-2">
            <h3 className="text-lg">Token moves</h3>
            {state.events.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Wallet</TableHead>
                    <TableHead>Move</TableHead>
                    <TableHead>Token</TableHead>
                    <TableHead className="text-right">Value</TableHead>
                    <TableHead>Transaction</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.events.slice(0, 150).map((e, i) => {
                    const tx = EXPLORER.tx(e.chain, e.tx);
                    return (
                      <TableRow key={`${e.tx}:${e.token}:${i}`}>
                        <TableCell className="text-muted-foreground">{e.time ? ago(e.time) : "n/a"}</TableCell>
                        <TableCell>{e.wallet.label}</TableCell>
                        <TableCell>
                          <Badge variant={e.side === "buy" ? "green" : e.side === "sell" ? "red" : "default"}>
                            {e.side === "buy"
                              ? "Bought"
                              : e.side === "sell"
                                ? "Sold"
                                : e.side === "in"
                                  ? "Received"
                                  : "Sent"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Link href={`/?chain=${e.chain}&address=${encodeURIComponent(e.token)}`} className="text-ink">
                            {e.symbol ? `$${e.symbol}` : short(e.token)}
                          </Link>
                        </TableCell>
                        <TableCell className="fig text-right">{usd(e.usd)}</TableCell>
                        <TableCell>
                          {tx ? (
                            <a href={tx} target="_blank" rel="noopener noreferrer" className="fig text-ink-2">
                              {short(e.tx)}
                              <span className="sr-only"> (opens the explorer in a new tab)</span>
                            </a>
                          ) : (
                            <span className="fig">{short(e.tx)}</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : allFailed ? (
              <NotChecked>No wallet could be read.</NotChecked>
            ) : (
              <NotChecked checked>No token moves in the transactions read.</NotChecked>
            )}
            <p className="text-muted-foreground text-sm">
              Solana values are at today&apos;s DexScreener price, not the price at the time. EVM values come from
              Blockscout&apos;s current rate.
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function Wallets() {
  const ready = useHydrated();
  const list = useWallets();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const rawTag = params.get("tag") ?? "all";
  const tag = (WALLET_TAGS as readonly string[]).includes(rawTag) ? rawTag : "all";
  const shown = tag === "all" ? list : list.filter((w) => w.tag === tag);

  return (
    <div className="space-y-12 pt-10">
      <header className="max-w-[65ch]">
        <h1 className="text-[clamp(2rem,1.5rem+2vw,3rem)] leading-tight">Your whale and KOL wallets</h1>
        <p className="text-ink-2 mt-3 text-[17px]">
          Label the wallets you follow. Scans tag them in the holders and whale tables, and a coin bought by two or more
          of them is flagged. The list lives in this browser only, so export it to keep a copy.
        </p>
      </header>
      {!ready ? (
        <div className="space-y-8" aria-busy="true" aria-label="Loading your wallets">
          {[200, 260].map((h) => (
            <div key={h} className="panel space-y-3" style={{ minHeight: h }}>
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-10 w-full max-w-xl" />
              <Skeleton className="h-10 w-full max-w-xl" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <section aria-labelledby="add-title" className="panel sweep fx-edge space-y-3">
            <SectionHead title="Add a wallet" id="add-title" />
            <AddForm />
          </section>
          <section aria-labelledby="list-title" className="panel sweep fx-edge space-y-3">
            <SectionHead title={`On your list: ${list.length}`} id="list-title" />
            {list.length ? (
              <Tabs
                value={tag}
                onValueChange={(v) => router.replace(v === "all" ? path : `${path}?tag=${v}`, { scroll: false })}
              >
                <TabsList aria-label="Show kind" className="w-fit">
                  <TabsTrigger value="all">All</TabsTrigger>
                  {WALLET_TAGS.map((t) => (
                    <TabsTrigger key={t} value={t}>
                      {t}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            ) : null}
            <ListTable list={shown} />
          </section>
          <Activity list={shown} />
          <ImportExport list={list} />
        </>
      )}
    </div>
  );
}
