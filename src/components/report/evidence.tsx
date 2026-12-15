import { ENGINE_KEYS } from "@/lib/engines/core";
import { count, hours, pct, price, signedPct, usd } from "@/lib/format";
import type { Engine, Report } from "@/lib/types";
import { cn } from "@/lib/utils";
import { NotChecked, SectionHead, SourceLink, TONE_TEXT, TONE_WORD, ToneMark } from "./bits";

function EngineBlock({ e }: { e: Engine }) {
  return (
    <section id={`engine-${e.key}`} aria-labelledby={`engine-${e.key}-title`} className="scroll-mt-24">
      <div className="border-rule-2 flex items-baseline justify-between gap-3 border-t pt-3">
        <h3 id={`engine-${e.key}-title`} className="text-lg">
          {e.name}
        </h3>
        <p className="text-muted-foreground text-sm">
          {e.available && e.score !== null ? (
            <>
              <span className="fig text-ink">{e.score}</span> of 100, weight {e.weight}%
            </>
          ) : (
            "Not scored"
          )}
        </p>
      </div>
      {!e.available && e.note ? (
        <div className="mt-3">
          <NotChecked checked={e.note.startsWith("Checked")}>{e.note}</NotChecked>
        </div>
      ) : null}
      {e.flags.length ? (
        <ul className="mt-2">
          {e.flags.map((f, i) => (
            <li key={i} className="border-rule flex gap-2.5 border-b py-2 last:border-b-0">
              <ToneMark tone={f.tone} />
              <div className="min-w-0">
                <p className="text-ink text-[15px]">
                  <span className="sr-only">{TONE_WORD[f.tone]}: </span>
                  <span className={cn(f.tone !== "info" && "font-medium", f.tone === "bad" && TONE_TEXT.bad)}>
                    {f.text}
                  </span>
                </p>
                <p className="text-muted-foreground text-sm [overflow-wrap:anywhere]">
                  {f.evidence}
                  {f.source ? (
                    <>
                      {" "}
                      <SourceLink source={f.source} />
                    </>
                  ) : null}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function Evidence({ report }: { report: Report }) {
  return (
    <section aria-labelledby="evidence-title" className="panel sweep fx-edge space-y-6">
      <h2 id="evidence-title" className="text-2xl">
        Evidence by engine
      </h2>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        {ENGINE_KEYS.map((k) => (
          <EngineBlock key={k} e={report.engines[k]} />
        ))}
      </div>
    </section>
  );
}

function Fact({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="border-rule border-b py-2">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className={cn("fig text-ink text-[17px]", tone)}>{value}</dd>
    </div>
  );
}

function changeTone(v: number | null) {
  if (v === null) return undefined;
  return v >= 0 ? "text-grass" : "text-red";
}

export function MarketFactsView({ report }: { report: Report }) {
  const m = report.market;
  return (
    <section aria-labelledby="market-title" className="panel sweep fx-edge space-y-3">
      <SectionHead title="Market" id="market-title">
        {m ? (
          <SourceLink
            source={{ label: "DexScreener", url: `https://dexscreener.com/${report.chain}/${m.main.pair}` }}
          />
        ) : null}
      </SectionHead>
      {!m ? (
        <NotChecked>
          DexScreener has no pools for this token, so there is no price, liquidity or volume to show.
        </NotChecked>
      ) : (
        <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-3 lg:grid-cols-4">
          <Fact label="Price" value={price(m.price)} />
          <Fact label="Market cap" value={usd(m.mcap)} />
          <Fact label="Liquidity" value={usd(m.liq)} />
          <Fact label="24h volume" value={usd(m.vol)} />
          <Fact label="1h change" value={signedPct(m.pc1)} tone={changeTone(m.pc1)} />
          <Fact label="24h change" value={signedPct(m.pc24)} tone={changeTone(m.pc24)} />
          <Fact label="24h trades" value={`${count(m.buys)} buys, ${count(m.sells)} sells`} />
          <Fact label="Pools" value={count(m.pairCount)} />
          <Fact label="First pool" value={m.oldest ? `${hours((report.readAt - m.oldest) / 36e5)} ago` : "n/a"} />
          <Fact label="Native or stable share" value={pct(m.realShare === null ? null : m.realShare * 100, 0)} />
          <Fact label="Main pool" value={`${m.main.dex}, ${m.main.base}/${m.main.quote}`} />
          <Fact label="Main pool liquidity" value={usd(m.main.liquidity)} />
        </dl>
      )}
    </section>
  );
}

export function SourcesView({ report }: { report: Report }) {
  return (
    <section aria-labelledby="sources-title" className="panel sweep fx-edge space-y-3">
      <SectionHead title="Sources for this read" id="sources-title" />
      <ul className="grid gap-x-8 sm:grid-cols-2">
        {report.sources.map((s) => (
          <li key={s.id} className="border-rule flex items-baseline justify-between gap-3 border-b py-2 text-[15px]">
            <span className="text-ink">{s.label}</span>
            <span
              className={cn(
                "text-right text-sm",
                s.state === "ok" ? "text-grass" : s.state === "error" ? "text-red" : "text-muted-foreground",
              )}
            >
              {s.state === "ok" ? s.detail : s.state === "error" ? s.detail : `Skipped: ${s.detail}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
