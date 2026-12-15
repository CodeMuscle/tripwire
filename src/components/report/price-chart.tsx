"use client";

import { CandlestickSeries, ColorType, createChart, HistogramSeries, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LINKS } from "@/lib/chains";
import { useFetch } from "@/hooks/use-scan";
import { useSchemeKey } from "@/hooks/theme";
import { NotChecked, SectionHead, Skeleton, SourceLink } from "./bits";

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

const FRAMES = [
  { id: "15m", label: "15 min" },
  { id: "1h", label: "1 hour" },
  { id: "4h", label: "4 hours" },
  { id: "1d", label: "1 day" },
] as const;
type Frame = (typeof FRAMES)[number]["id"];

/**
 * Lightweight Charts parses rgb and hex, not oklch or color-mix, so resolve the token on a probe
 * element (which settles var() and color-mix) and then through a canvas pixel.
 */
function tokenColor(name: string, alpha = 1): string {
  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  document.body.appendChild(probe);
  const v = getComputedStyle(probe).color;
  probe.remove();
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const ctx = c.getContext("2d");
  if (!ctx || !v) return `rgba(0,0,0,${alpha})`;
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgba(${r},${g},${b},${alpha})`;
}

function fmtPrice(p: number): string {
  if (!Number.isFinite(p)) return "";
  if (p === 0) return "0";
  const a = Math.abs(p);
  if (a >= 1) return p.toLocaleString("en", { maximumFractionDigits: 4 });
  const digits = Math.min(12, Math.max(2, -Math.floor(Math.log10(a)) + 3));
  return p.toFixed(digits);
}

export function PriceChart({ chain, pool }: { chain: string; pool: string }) {
  const [tf, setTf] = useState<Frame>("1h");
  const fetched = useFetch<{ candles: Candle[] }>(
    `/api/chart?chain=${encodeURIComponent(chain)}&pool=${encodeURIComponent(pool)}&tf=${tf}`,
  );
  const state =
    fetched.status === "ready"
      ? { status: "ready" as const, candles: fetched.data.candles }
      : fetched.status === "error"
        ? fetched
        : { status: "loading" as const };
  const retry = fetched.retry;
  const box = useRef<HTMLDivElement>(null);
  const candles = state.status === "ready" ? state.candles : null;
  // Redraw in the new colours when the mode or look changes.
  const scheme = useSchemeKey();

  useEffect(() => {
    if (!candles || !candles.length || !box.current) return;
    const ink = tokenColor("--color-muted-ink");
    const grid = tokenColor("--color-grid");
    const up = tokenColor("--color-grass");
    const down = tokenColor("--color-red");
    const ch = createChart(box.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: ink,
        fontFamily: getComputedStyle(document.body).fontFamily,
        fontSize: 12,
        attributionLogo: true,
      },
      grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      rightPriceScale: { borderColor: grid },
      timeScale: { borderColor: grid, timeVisible: tf !== "1d", secondsVisible: false },
      localization: { priceFormatter: fmtPrice },
      crosshair: { mode: 1 },
    });
    const series = ch.addSeries(CandlestickSeries, {
      upColor: up,
      downColor: down,
      wickUpColor: up,
      wickDownColor: down,
      borderVisible: false,
      priceFormat: { type: "custom", formatter: fmtPrice, minMove: 1e-12 },
    });
    series.setData(
      candles.map((k) => ({ time: k.time as UTCTimestamp, open: k.open, high: k.high, low: k.low, close: k.close })),
    );
    const vol = ch.addSeries(HistogramSeries, {
      priceScaleId: "vol",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    ch.priceScale("vol").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    const volUp = tokenColor("--color-grass", 0.35);
    const volDown = tokenColor("--color-red", 0.35);
    vol.setData(
      candles.map((k) => ({
        time: k.time as UTCTimestamp,
        value: k.volume,
        color: k.close >= k.open ? volUp : volDown,
      })),
    );
    ch.timeScale().fitContent();
    return () => {
      ch.remove();
    };
  }, [candles, tf, scheme]);

  const last = state.status === "ready" && state.candles.length ? state.candles[state.candles.length - 1] : null;

  return (
    <section aria-labelledby="chart-title" className="panel sweep fx-edge space-y-3">
      <SectionHead title="Price, main pool" id="chart-title">
        <SourceLink source={{ label: "GeckoTerminal", url: LINKS.gecko(chain, pool) }} />
      </SectionHead>
      <Tabs value={tf} onValueChange={(v) => setTf(v as Frame)}>
        <TabsList aria-label="Candle size" className="w-fit">
          {FRAMES.map((f) => (
            <TabsTrigger key={f.id} value={f.id} data-command={`Chart: ${f.label} candles`}>
              {f.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {state.status === "loading" ? (
        <Skeleton className="h-[320px] w-full" />
      ) : state.status === "error" ? (
        <div className="space-y-2">
          <NotChecked>Candles could not be loaded: {state.error}.</NotChecked>
          <button
            type="button"
            onClick={retry}
            className="text-ink-2 hover:text-ink cursor-pointer text-sm underline underline-offset-2"
          >
            Try the candles again
          </button>
        </div>
      ) : !state.candles.length ? (
        <NotChecked>GeckoTerminal has no candles for this pool yet.</NotChecked>
      ) : (
        <>
          <div
            ref={box}
            className="h-[320px] w-full"
            role="img"
            aria-label={`Candlestick chart, ${state.candles.length} candles in USD`}
          />
          {last ? (
            <p className="text-muted-foreground text-sm">
              Last close <span className="fig text-ink">${fmtPrice(last.close)}</span>, {state.candles.length} candles
              from GeckoTerminal.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
