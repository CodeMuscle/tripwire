"use client";

import { useState } from "react";
import { SectionHead, Skeleton } from "@/components/report/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isAnthropicKey } from "@/lib/ai";
import { useHydrated } from "@/hooks/store";
import { setLook, useLook, type Look } from "@/hooks/theme";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { cn } from "@/lib/utils";
import { aiKey, DEFAULT_SETTINGS, PUBLIC_SOLANA_RPC, settingsStore, useAiKey, useSettings } from "@/hooks/settings";

function Saved({ show }: { show: boolean }) {
  return (
    <span className="text-grass text-sm" role="status">
      {show ? "Saved" : ""}
    </span>
  );
}

function useFlash() {
  const [on, setOn] = useState(false);
  return [
    on,
    () => {
      setOn(true);
      setTimeout(() => setOn(false), 1800);
    },
  ] as const;
}

function AiKeyForm() {
  const key = useAiKey();
  const settings = useSettings();
  const [draft, setDraft] = useState("");
  const [remember, setRemember] = useState(settings.rememberKey);
  const [error, setError] = useState<string | null>(null);
  const [saved, flash] = useFlash();

  return (
    <section aria-labelledby="ai-title" className="panel sweep fx-edge space-y-4">
      <SectionHead title="Anthropic key for the AI read" id="ai-title" />
      <p className="text-ink-2 max-w-[68ch] text-[15px]">
        The AI read is optional. It runs in this browser and sends your key to api.anthropic.com only, never to
        Tripwire&apos;s server. Each read is billed to your Anthropic account. Create a key in the Anthropic Console
        under API keys.
      </p>
      {key ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="fig text-ink text-[15px]">
            {key.slice(0, 10)}
            {"•".repeat(8)}
            {key.slice(-4)}
          </p>
          <p className="text-muted-foreground text-sm">
            {settings.rememberKey ? "Kept in this browser" : "Kept until you close this tab"}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              aiKey.set("", false);
              settingsStore.set((s) => ({ ...s, rememberKey: false }));
              setRemember(false);
            }}
          >
            Forget the key
          </Button>
        </div>
      ) : null}
      <form
        className="max-w-xl space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const k = draft.trim();
          if (!isAnthropicKey(k)) {
            setError("That does not look like an Anthropic API key. It starts with sk-ant-");
            return;
          }
          setError(null);
          aiKey.set(k, remember);
          settingsStore.set((s) => ({ ...s, rememberKey: remember }));
          setDraft("");
          flash();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="ai-key">{key ? "Replace the key" : "API key"}</Label>
          <Input
            id="ai-key"
            data-command="Enter your Anthropic key"
            type="password"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-ant-…"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "ai-key-error" : undefined}
            className="fig"
          />
          {error ? (
            <p id="ai-key-error" role="alert" className="text-red text-sm">
              {error}
            </p>
          ) : null}
        </div>
        <label className="flex min-h-10 items-center gap-2.5 text-[15px]">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="size-4 accent-[var(--color-signal)]"
          />
          Remember it in this browser. Leave unticked on a shared computer.
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit">Save key</Button>
          <Saved show={saved} />
        </div>
      </form>
    </section>
  );
}

function SolanaForm() {
  const s = useSettings();
  const [helius, setHelius] = useState(s.heliusKey);
  const [rpc, setRpc] = useState(s.solanaRpc);
  const [error, setError] = useState<string | null>(null);
  const [saved, flash] = useFlash();
  return (
    <section aria-labelledby="sol-title" className="panel sweep fx-edge space-y-4">
      <SectionHead title="Solana access for wallet activity" id="sol-title" />
      <p className="text-ink-2 max-w-[68ch] text-[15px]">
        Reading what your Solana wallets bought takes many RPC calls, and the public endpoint limits them hard. A free
        Helius key or your own RPC address makes it reliable. Both stay in this browser and are used from it.
      </p>
      <form
        className="max-w-xl space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const r = rpc.trim();
          if (r && !/^https:\/\/[^\s/]+/.test(r)) {
            setError("The RPC address must start with https://");
            return;
          }
          setError(null);
          settingsStore.set((x) => ({ ...x, heliusKey: helius.trim(), solanaRpc: r }));
          flash();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="helius">Helius API key</Label>
          <Input
            id="helius"
            data-command="Enter a Helius key"
            type="password"
            value={helius}
            onChange={(e) => setHelius(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="fig"
          />
          <p className="text-muted-foreground text-sm">When set, it wins over the RPC address below.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rpc">Solana RPC address</Label>
          <Input
            id="rpc"
            type="url"
            value={rpc}
            onChange={(e) => setRpc(e.target.value)}
            placeholder={PUBLIC_SOLANA_RPC}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "rpc-error" : "rpc-help"}
            className="fig"
          />
          {error ? (
            <p id="rpc-error" role="alert" className="text-red text-sm">
              {error}
            </p>
          ) : (
            <p id="rpc-help" className="text-muted-foreground text-sm">
              Empty uses the public endpoint.
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit">Save Solana access</Button>
          <Saved show={saved} />
        </div>
      </form>
    </section>
  );
}

function ScanPrefs() {
  const s = useSettings();
  const [min, setMin] = useState(String(s.minUsd));
  const [error, setError] = useState<string | null>(null);
  const [saved, flash] = useFlash();
  return (
    <section aria-labelledby="prefs-title" className="panel sweep fx-edge space-y-4">
      <SectionHead title="Scanning" id="prefs-title" />
      <form
        className="max-w-xl space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(min.replace(/[$,\s]/g, ""));
          if (!Number.isFinite(n) || n < 500 || n > 10_000_000) {
            setError("Use a size between 500 and 10,000,000 dollars");
            return;
          }
          setError(null);
          settingsStore.set((x) => ({ ...x, minUsd: Math.round(n) }));
          flash();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="min-usd">Smallest whale trade to list, in dollars</Label>
          <Input
            id="min-usd"
            data-command="Set the smallest whale trade"
            inputMode="numeric"
            value={min}
            onChange={(e) => setMin(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "min-error" : "min-help"}
            className="fig max-w-48"
          />
          {error ? (
            <p id="min-error" role="alert" className="text-red text-sm">
              {error}
            </p>
          ) : (
            <p id="min-help" className="text-muted-foreground text-sm">
              Changes the whale table only. The whale engine always scores trades of $2,000 or more, so scores stay
              comparable. Default {DEFAULT_SETTINGS.minUsd.toLocaleString("en")}.
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit">Save size</Button>
          <Saved show={saved} />
        </div>
      </form>
      <label className="flex min-h-10 max-w-xl items-center gap-2.5 text-[15px]">
        <input
          type="checkbox"
          checked={s.autoRefresh}
          onChange={(e) => settingsStore.set((x) => ({ ...x, autoRefresh: e.target.checked }))}
          className="size-4 accent-[var(--color-signal)]"
        />
        Rescan the open token every 60 seconds while the tab is in view
      </label>
    </section>
  );
}

const LOOKS: { id: Look; name: string; line: string; swatch: string[] }[] = [
  {
    id: "console",
    name: "Console",
    line: "An instrument panel: graphite in three steps, hairline panels, amber for what you act on.",
    swatch: ["oklch(21% 0.009 250)", "oklch(29% 0.01 250)", "oklch(82% 0.15 80)"],
  },
  {
    id: "vantage",
    name: "Vantage",
    line: "A scanner at night: blue-black ground, steel ink, corner ticks, one lime signal for findings.",
    swatch: ["oklch(17% 0.014 235)", "oklch(27% 0.014 235)", "oklch(89% 0.19 126)"],
  },
];

function Appearance() {
  const look = useLook();
  return (
    <section aria-labelledby="look-title" className="panel sweep fx-edge space-y-4">
      <SectionHead title="Appearance" id="look-title" />
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-ink-2 text-[15px]">Colour mode</p>
        <ThemeToggle />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-ink-2 mb-2 text-[15px]">Look</legend>
        <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
          {LOOKS.map((l) => (
            <label
              key={l.id}
              className={cn(
                "border-rule hover:border-rule-2 relative flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors duration-[var(--dur-micro)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--color-focus)]",
                look === l.id && "border-signal bg-signal-soft/40",
              )}
            >
              <input
                type="radio"
                name="look"
                value={l.id}
                checked={look === l.id}
                onChange={() => setLook(l.id)}
                className="sr-only"
              />
              <span aria-hidden="true" className="flex h-10 w-16 shrink-0 overflow-hidden rounded-md">
                {l.swatch.map((c) => (
                  <span key={c} className="flex-1" style={{ background: c }} />
                ))}
              </span>
              <span>
                <span className="text-ink block font-medium">{l.name}</span>
                <span className="text-muted-foreground block text-sm">{l.line}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
}

export function SettingsForm() {
  const ready = useHydrated();
  return (
    <div className="space-y-12 pt-10">
      <header className="max-w-[65ch]">
        <h1 className="text-[clamp(2rem,1.5rem+2vw,3rem)] leading-tight">Settings</h1>
        <p className="text-ink-2 mt-3 text-[17px]">
          Everything here is stored in this browser only. Tripwire has no accounts and keeps nothing about you.
        </p>
      </header>
      {ready ? (
        <>
          <Appearance />
          <AiKeyForm />
          <SolanaForm />
          <ScanPrefs />
        </>
      ) : (
        <div className="space-y-6" aria-busy="true" aria-label="Loading your settings">
          {[160, 260, 300, 220].map((h) => (
            <div key={h} className="panel space-y-3">
              <Skeleton className="h-6 w-56" />
              <Skeleton className="h-4 w-full max-w-lg" />
              <Skeleton className="w-full max-w-xl" style={{ height: h - 90 }} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
