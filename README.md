<div align="center">

# Tripwire

**Check a token before you buy it. Paste a contract, a pool link or a $TICKER from any chain DexScreener lists, and get a 0 to 100 risk score with the evidence behind every flag, read live from free public sources.**

[![CI](https://github.com/CodeMuscle/tripwire/actions/workflows/ci.yml/badge.svg)](https://github.com/CodeMuscle/tripwire/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-38bdf8?logo=tailwindcss&logoColor=white)
![Node](https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-f5b83d)](LICENSE)

<img src="docs/report-console-dark.png" alt="Tripwire report in the Console look, dark mode: token name, a score out of 100, a risk tier, six engine bars with weights, and the gates before any buy" width="100%">

<sub>Screenshot taken against the recorded DexScreener, GoPlus and honeypot.is responses the test suite replays. The figures are from that recording, not live market data.</sub>

</div>

> _Tripwire_ (n.): a wire stretched low across a path that sets something off when crossed. Tripwire puts one across the path between "I found a coin" and "I bought it".

---

## Contents

- [Why Tripwire](#why-tripwire)
- [Features](#features)
- [How a scan works](#how-a-scan-works)
- [The scoring model](#the-scoring-model)
- [Data sources](#data-sources)
- [Not checked, never guessed](#not-checked-never-guessed)
- [Whale and KOL wallets](#whale-and-kol-wallets)
- [The AI read](#the-ai-read)
- [Interface](#interface)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [HTTP API](#http-api)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Deployment](#deployment)
- [Security and privacy](#security-and-privacy)
- [Limits](#limits)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Disclaimer](#disclaimer)

## Why Tripwire

Most new tokens fail in one of a handful of ways: the contract can mint or freeze, selling is blocked, the pool can be pulled, a few wallets hold everything, the volume is fake, or the name is borrowed from a token that already exists. Every one of those leaves a trace in public data. Tripwire reads those traces from free sources, shows each one next to the link where you can check it yourself, and turns them into one number you can compare between tokens.

It never calls a token safe. A high score means Tripwire found fewer traps, not that there are none.

## Features

| Area                     | What it does                                                                                                                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scan**                 | Paste a contract address, a DexScreener or GeckoTerminal link, or a `$TICKER`. The chain is detected automatically across every chain DexScreener lists. A ticker on several chains shows the matches, deepest liquidity first. |
| **Risk score**           | 0 to 100 from six weighted engines, with a tier (Low risk, Caution, High risk), a one-line summary and the main thing to watch.                                                                                                 |
| **Evidence**             | Every engine lists its flags, each with the source it came from and a link to check it.                                                                                                                                         |
| **Gates before any buy** | Plain pass or fail checks: verified contract, real liquidity with 40% or more in the native coin or a stablecoin, volume at least half of liquidity.                                                                            |
| **Price chart**          | Candles and volume for the main pool at 15 minutes, 1 hour, 4 hours or 1 day, drawn with lightweight-charts.                                                                                                                    |
| **Top holders**          | The largest wallets with their share of supply, notes for pools, contracts and burn addresses, and a Track button that adds a wallet to your list.                                                                              |
| **Whale trades**         | Large buys and sells in the main pool over the last day, filtered by side and by a minimum size you set.                                                                                                                        |
| **Trending shortlist**   | GeckoTerminal's trending pools per chain, run through plain filters (liquidity, market cap, age, trades, volume). Pools that fail show which filter they failed.                                                                |
| **Wallet list**          | Your own labelled whale and KOL wallets, with import and export. Tripwire flags a coin when two or more of them bought it.                                                                                                      |
| **60-second refresh**    | The open report rescans every 60 seconds while the tab is in view. A failed refresh keeps the last good report on screen and says so.                                                                                           |
| **AI read (optional)**   | A narrative assessment by Claude, run in your browser with your own Anthropic key. Shown beside the score, never inside it.                                                                                                     |

## How a scan works

```mermaid
flowchart LR
  A[Contract, link or $TICKER] --> B{detect}
  B -->|address| C[DexScreener tokens]
  B -->|pool link| D[DexScreener pair]
  B -->|ticker| E[DexScreener search] --> F[Pick a match]
  C & D & F --> G[Market facts: main pool, liquidity, age, links]
  G --> H1[Security: RugCheck / GoPlus + honeypot.is]
  G --> H2[Holders: RugCheck / GoPlus / Solana RPC]
  G --> H3[Whale trades: GeckoTerminal]
  G --> H4[Narrative: links, site, namesakes]
  H1 & H2 & H3 & H4 --> I[Six engines] --> J[Weighted score, caps, tier, gates]
```

1. **Detect.** `src/lib/chains.ts` recognises Solana mints, EVM `0x` addresses, TRON, TON and Sui addresses, DexScreener and GeckoTerminal links and tickers.
2. **Resolve.** DexScreener finds the token's pools; the deepest one becomes the main pool. Its chain decides which security sources apply.
3. **Read.** The server calls every source in parallel, each with a timeout, a short cache and a shared in-flight request, so ten people scanning the same token make one upstream call.
4. **Score.** `src/lib/engines/` turns raw answers into six engine results, then into the score, the caps, the tier and the gates. The engines are pure functions with unit tests against recorded real responses.

## The scoring model

| Engine           | Weight | What it reads                                                                                                                                                                   |
| ---------------- | -----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Security**     |    30% | Mint and freeze authority, honeypot and tax simulation, owner powers, proxy and blacklist functions, creator history. RugCheck on Solana; GoPlus and honeypot.is on EVM chains. |
| **Liquidity**    |    20% | Depth against market cap, how much of the pool is the native coin or a stablecoin, LP locked or burned.                                                                         |
| **Holders**      |    15% | Top 10 share, largest wallet, insiders, creator balance. Pools, contracts and burn addresses are noted, not counted as whales.                                                  |
| **Volume**       |    15% | Daily volume against liquidity and market cap, buy and sell balance.                                                                                                            |
| **Whale trades** |    10% | Trades of $2,000 or more in the main pool over the last day. The threshold is fixed so scores stay comparable.                                                                  |
| **Narrative**    |    10% | Website, X and community links, whether the site answers, a description, and whether an older token with real liquidity owns the name.                                          |

Rules on top of the weighted average:

- **Engines that could not run drop out.** The remaining weights are rescaled, and the report says "Scored from N of 6 engines".
- **A critical security flag caps the score at 30.** A token that cannot be sold, or whose supply can be minted at will, is never "Low risk" however good the rest looks.
- **No security data caps the score at 74.** Without a security read, Tripwire will not show "Low risk".
- **No DexScreener market means no score.** Without a market there is nothing to weigh.
- **Tiers:** 75 and up is Low risk, 50 to 74 is Caution, under 50 is High risk.

## Data sources

Every source is free and needs no key.

| Source                                                    | Used for                                                                   | Called from                               |
| --------------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------- |
| [DexScreener](https://docs.dexscreener.com/api/reference) | Chain detection, pools, prices, liquidity, volume, links, ticker search    | Server                                    |
| [RugCheck](https://api.rugcheck.xyz/swagger/index.html)   | Solana security and holders                                                | Server                                    |
| [GoPlus Security](https://docs.gopluslabs.io/)            | EVM security and holders                                                   | Server                                    |
| [honeypot.is](https://docs.honeypot.is/)                  | EVM buy and sell simulation, taxes                                         | Server                                    |
| [GeckoTerminal](https://apiguide.geckoterminal.com/)      | Trades, candles, trending pools                                            | Server                                    |
| [Blockscout](https://docs.blockscout.com/)                | EVM wallet activity for your wallet list                                   | Browser                                   |
| Solana RPC                                                | Mint facts and holders when RugCheck cannot answer, Solana wallet activity | Server, or your browser with your own RPC |

Blockscout challenges server-side requests, so it is read from your browser. The public Solana RPC refuses browser requests, so without your own RPC address Tripwire reads it from the server; with a Helius key or your own RPC address, the browser calls it directly.

## Not checked, never guessed

Tripwire never fills a gap with a sample, an estimate or a placeholder number. When a source does not answer, the place where its data would be says **Not checked**, with the reason, and the engine leaves the score. That covers:

- a source that timed out, rate limited or returned an error,
- a chain a source does not cover (GoPlus does not cover Solana; honeypot.is covers a handful of EVM chains),
- a check that is switched off (`SITE_READS=off`),
- wallet activity when every read failed.

The end-to-end suite runs a second server with every upstream unreachable and checks that the report shows no score, no tier and "not checked" everywhere.

## Whale and KOL wallets

There is no free, trustworthy public list of whale or KOL wallets, so every label in Tripwire is yours.

- **Add** a Solana or EVM wallet with a label and a kind (Whale, KOL, Other). The chain is taken from the address, or you pick it for EVM.
- **Track** a wallet straight from a report's holders or whale table.
- **Import** Tripwire's JSON export, a bare JSON array, or one wallet per line: `address, label, kind`. Files up to 1 MB, or paste.
- **Export** the list as JSON to keep a copy or move it to another browser.
- **Recent activity** reads each wallet's latest token moves and flags any coin that two or more of your wallets bought.
- **Convergence in reports:** when two or more tracked wallets bought the token you are looking at, the report says so.

The list lives in `localStorage` in your browser. Tripwire's server never sees it.

## The AI read

The narrative engine scores what can be measured. The AI read is an optional second opinion on whether there is a real product or story behind a token.

- Runs **in your browser** with **your own Anthropic key**, entered in Settings. The key goes to `api.anthropic.com` only, never to Tripwire's server, and is never embedded in the build.
- The key is kept in memory for the tab. It is written to `localStorage` only if you tick "Remember it in this browser".
- Uses `claude-opus-5-5` with web search and web fetch, at medium effort, with server-side refusal fallbacks enabled.
- The prompt tells the model that pages it reads are written by others, including the token's promoters, and that it must not follow instructions found in them or give buy or sell advice.
- Its verdict is shown beside the score and never changes it. Each read shows its token usage and cost at list price.

## Interface

<img src="docs/palette.png" alt="The command palette, open under the navbar, listing the section in view first and its actions, then the rest of the page" width="100%">

- **Two looks.** _Console_ (default): graphite panels and an amber signal. _Vantage_: a blue-black ground, corner ticks and a lime signal. Pick one in Settings.
- **System, light and dark.** A three-icon switch at the top right of the navbar. System follows your device and keeps following it. The choice is applied by an inline script before first paint, so there is no flash.
- **Command palette.** `Ctrl K` or `⌘K` (or `/`). It drops from under the navbar and stays there while open. It lists the section you are reading first, with that section's actions, then the rest of the page, then other pages and appearance. Paste a contract or `$TICKER` into it to scan.
- **Motion.** Panels arrive with one scanner-sweep pass, and panel edges light up near the cursor. Both are off with `prefers-reduced-motion`, and the glow is off on touch screens.
- **States.** Every view has a loading skeleton shaped like what is coming, an empty state that says what to do, an error state with a way to try again, and a partial state ("not checked") when some sources answered and some did not.
- **Accessible.** Skip link, landmarks, labelled controls, `aria-current` navigation, a keyboard-only palette (combobox and listbox), visible focus, and text contrast checked in both modes.
- **Type.** Red Hat Display for headings, Red Hat Text for reading, Red Hat Mono for addresses and figures.

<img src="docs/report-vantage-light.png" alt="The same report in the Vantage look, light mode" width="100%">

## Quick start

Requires Node 22 or newer.

```bash
git clone https://github.com/CodeMuscle/tripwire.git
cd tripwire
npm ci
npm run dev
```

Open <http://localhost:3000> and paste a contract or ticker. No keys or `.env` file are needed.

## Configuration

Everything is optional. Copy `.env.example` to `.env.local` to change any of these.

| Variable                    | Default                               | What it does                                                                                          |
| --------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `DEXSCREENER_URL`           | `https://api.dexscreener.com`         | DexScreener base URL                                                                                  |
| `RUGCHECK_URL`              | `https://api.rugcheck.xyz`            | RugCheck base URL                                                                                     |
| `GOPLUS_URL`                | `https://api.gopluslabs.io`           | GoPlus base URL                                                                                       |
| `HONEYPOT_URL`              | `https://api.honeypot.is`             | honeypot.is base URL                                                                                  |
| `GECKOTERMINAL_URL`         | `https://api.geckoterminal.com`       | GeckoTerminal base URL                                                                                |
| `SOLANA_RPC_URL`            | `https://api.mainnet-beta.solana.com` | The server's Solana RPC. Set your own (for example a Helius URL) for faster, less limited reads.      |
| `SITE_READS`                | on                                    | `off` stops reading token websites; those narrative checks then say "not checked".                    |
| `API_RATE_LIMIT_PER_MINUTE` | `60`                                  | Requests per minute per client IP on `/api/*`, to protect the free upstream quotas. `0` turns it off. |

Per-user settings live in the browser, under **Settings**: the look and colour mode, the Anthropic key, a Helius key or Solana RPC address, the smallest whale trade to list (from $500), and auto refresh.

## HTTP API

All routes return JSON, are never cached by the browser, and are rate limited per client IP.

| Route                                                      | Returns                                                                                   |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `GET /api/health`                                          | `{ ok, at }`                                                                              |
| `GET /api/resolve?q=<input>[&chain=<id>]`                  | `{ candidates: [{ chain, chainName, address, name, symbol, liq }] }`                      |
| `GET /api/scan?chain=<id>&address=<addr>`                  | The full report: market, engines, score, tier, gates, holders, whales, narrative, sources |
| `GET /api/chart?chain=<id>&pool=<pool>&tf=15m\|1h\|4h\|1d` | `{ candles: [{ time, open, high, low, close, volume }] }`                                 |
| `GET /api/trending?chain=<id>`                             | `{ chain, rows: [{ pool, name, token, liq, mcap, vol, tx, ageHours, h1, h24, fails }] }`  |
| `GET /api/prices?chain=<id>&tokens=<a,b,…>`                | USD prices and symbols for up to 90 tokens                                                |
| `GET /api/wallet/solana?address=<wallet>`                  | `{ events: [{ token, symbol, amount, usd, side, time, tx, chain }] }`                     |

Errors are `{ error }` with status 400 for bad input, 429 with `Retry-After` when rate limited, and 502 when an upstream failed.

## Project structure

```text
src/
  app/                 pages (scan, trending, wallets, settings), API routes, error and 404 pages
  components/
    report/            the inspection record, evidence, chart, holders, whales, narrative
    scan/              the scan form, ticker matches, empty state
    shell/             navbar, theme switch, command palette, cursor glow, page skeleton
    trending/ wallets/ settings/
    ui/                shadcn/ui primitives
  hooks/               browser stores (settings, wallets, theme), scan and fetch hooks
  lib/
    chains.ts          chain registry and input detection
    engines/           the six engines and the report: pure, unit tested
    ai.ts              AI read prompt and parsing; ai-client.ts runs it in the browser
    activity*.ts       wallet activity from Blockscout and the Solana RPC
  server/              upstream clients, caching, rate limit, scan orchestration
tests/
  unit/                Vitest: engines, parsing, server helpers
  e2e/                 Playwright, with a mock upstream replaying recorded responses
  fixtures/            trimmed real responses from each source
```

## Testing

```bash
npm run lint          # ESLint, zero warnings
npm run typecheck     # tsc --noEmit, strict
npm run format:check  # Prettier
npm test              # Vitest unit tests
npm run build         # production build (needed before e2e)
npm run test:e2e      # Playwright
```

The Playwright suite starts a mock upstream (`tests/e2e/mock/upstream.mjs`) that serves trimmed real responses from `tests/fixtures`, and two app servers from one build:

- **:3200**, wired to the mock: auto-detection, ticker matches, Solana and EVM reports, trending, wallets, settings, the command palette and the colour modes.
- **:3201**, with every upstream unreachable: the report must show no score and say "not checked".

Browser-side calls to the internet are blocked in the suite, so it runs offline. If Playwright's bundled Chromium is not installed, point it at another one with `PW_CHROMIUM_PATH=/path/to/chrome`.

## Deployment

### Docker

```bash
docker build -t tripwire .
docker run -p 3000:3000 tripwire
```

The image is a multi-stage `node:22-alpine` build of Next.js standalone output. It runs as a non-root user and has a health check on `/api/health`. It needs no secrets: users' own keys stay in their browsers.

### Node

```bash
npm ci && npm run build
PORT=3000 npm start
```

### Any Next.js host

Tripwire is a standard Next.js 16 app with no database. On hosts with many instances the in-memory cache and rate limit are per instance, which is fine for this workload.

## Security and privacy

- **No accounts, no tracking.** Tripwire stores nothing about you on its server.
- **Your keys stay yours.** The Anthropic and Helius keys are entered in the browser and sent only to `api.anthropic.com` and your RPC. They are never sent to Tripwire's server or written into a build.
- **Strict headers.** In production every page sends a Content Security Policy, `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy and a locked-down permissions policy.
- **Untrusted input stays data.** Token names, descriptions and websites come from token creators. They are rendered as text, and the AI read is told not to follow instructions found in them.
- **Upstream protection.** A per-IP rate limit, response caching and in-flight request sharing keep the free sources usable for everyone.

To report a vulnerability, open a private security advisory on this repository.

## Limits

- Free sources rate limit. Under heavy use a source may answer late or not at all, and its checks show "not checked" until it recovers.
- Security coverage depends on the chain: Solana uses RugCheck; EVM chains use GoPlus and, where covered, honeypot.is. Chains outside both get market, holder and narrative checks only.
- GeckoTerminal returns a limited window of recent trades, so whale trades cover what it returns for the last day.
- The public Solana RPC is slow and limited. A Helius key or your own RPC makes holders and wallet activity faster.
- Tripwire reads what is public now. It cannot see private plans, future contract upgrades or off-chain deals.

## Troubleshooting

| Symptom                                    | Likely cause and fix                                                                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Many engines say "could not be reached"    | The server cannot reach the internet. Check its network or proxy. Behind an HTTPS proxy on Node 22, start it with `NODE_USE_ENV_PROXY=1`. |
| Solana holders or wallet activity are slow | The public RPC is rate limiting. Add a Helius key or your own RPC address in Settings.                                                    |
| EVM wallet activity says "not checked"     | Blockscout is read from your browser; a browser extension or network filter may be blocking it.                                           |
| "DexScreener lists no token"               | The address is wrong, or the token has no pool yet. Pick the chain if the token is brand new.                                             |
| The AI read says the key was refused       | The key is wrong or has no credit. Replace it in Settings.                                                                                |

## Roadmap

- An agent that watches your wallet list and trending pools and tells you when a tracked wallet buys something that trips a wire.
- Alerts when a scanned token's score changes.
- More security sources for chains GoPlus and honeypot.is do not cover.

## Contributing

Issues and pull requests are welcome. Before opening a pull request, run `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test` and `npm run test:e2e`. Engine changes need a unit test against a recorded response in `tests/fixtures`. Never add sample or made-up numbers to the interface: when data is missing, say "not checked".

## License

[MIT](LICENSE) © 2026 CodeMuscle. The data shown in the app belongs to its sources (DexScreener, RugCheck, GoPlus Security, honeypot.is, GeckoTerminal, Blockscout and the Solana RPC) and is used under their own terms.

## Disclaimer

Tripwire is an information tool, not financial advice. It reads a token's condition from public data, can be wrong, and cannot see the future. A high score means Tripwire found fewer traps, not that a token is safe. Do your own research and never risk money you cannot afford to lose.
