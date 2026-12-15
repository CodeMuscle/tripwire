import { LINKS } from "@/lib/chains";
import { num, pct } from "@/lib/format";
import type { Engine, GoPlusToken, HoneypotResult, RugReport, SolanaMintFacts, SourceRef } from "@/lib/types";
import { DEAD, EngineBuilder } from "./core";

const rugSrc = (a: string): SourceRef => ({ label: "RugCheck", url: LINKS.rug(a) });

export function rugAuthorities(rug: RugReport): { mint: string | null; freeze: string | null } {
  const mint = rug.mintAuthority !== undefined ? rug.mintAuthority : (rug.token?.mintAuthority ?? null);
  const freeze = rug.freezeAuthority !== undefined ? rug.freezeAuthority : (rug.token?.freezeAuthority ?? null);
  return { mint: mint || null, freeze: freeze || null };
}

/** Solana from RugCheck's report. */
export function securitySolana(rug: RugReport, address: string): Engine {
  const e = new EngineBuilder("security");
  const src = rugSrc(address);
  const { mint, freeze } = rugAuthorities(rug);
  if (mint) {
    e.add("bad", "Mint authority is still live", `Someone can print new supply: ${mint}`, src, 45);
    e.critical = true;
  } else e.add("good", "Mint authority revoked", "No new supply can be created", src);
  if (freeze) {
    e.add("bad", "Freeze authority is still live", "Wallets can be frozen so they cannot sell", src, 35);
    e.critical = true;
  } else e.add("good", "Freeze authority revoked", "Nobody can freeze holder wallets", src);
  if (rug.rugged) {
    e.add("bad", "RugCheck marks this token as rugged", "rugged = true", src, 100);
    e.critical = true;
  }
  for (const r of rug.risks ?? []) {
    const n = String(r.name ?? "");
    if (!n || /mint authority|freeze authority/i.test(n)) continue;
    // Holder, liquidity and creator risks are scored by their own engines.
    if (/holder|lp unlocked|liquidity|insider|creator/i.test(n)) continue;
    const danger = r.level === "danger";
    e.add(danger ? "bad" : "warn", n, r.description ?? "", src, danger ? 20 : 6);
  }
  const fee = num(rug.transferFee?.pct);
  if (fee !== null && fee > 0) e.add("warn", `Transfer fee of ${fee}%`, "Charged on every transfer", src, 10);
  const rs = num(rug.score_normalised);
  if (rs !== null) e.add("info", `RugCheck risk score: ${rs}`, "Their own scale, lower is safer", src);
  return e.done();
}

/** Solana from the RPC alone: only the two authorities can be read, so it says so. */
export function securitySolanaRpc(m: SolanaMintFacts, address: string, rugError: string): Engine {
  const e = new EngineBuilder("security");
  const src: SourceRef = { label: "Solana RPC", url: `https://solscan.io/token/${address}` };
  if (m.mintAuthority) {
    e.add("bad", "Mint authority is still live", `Someone can print new supply: ${m.mintAuthority}`, src, 45);
    e.critical = true;
  } else e.add("good", "Mint authority revoked", "Read from the mint account", src);
  if (m.freezeAuthority) {
    e.add("bad", "Freeze authority is still live", "Wallets can be frozen so they cannot sell", src, 35);
    e.critical = true;
  } else e.add("good", "Freeze authority revoked", "Read from the mint account", src);
  e.add(
    "info",
    "Not checked: RugCheck's wider risk list",
    `${rugError}. Only the mint account was read.`,
    rugSrc(address),
  );
  return e.done();
}

const EVM_CHECKS: [key: string, text: string, penalty: number, tone: "bad" | "warn"][] = [
  ["is_mintable", "Owner can mint more tokens", 20, "warn"],
  ["hidden_owner", "Hidden owner", 20, "bad"],
  ["can_take_back_ownership", "Ownership can be reclaimed after renouncing", 25, "bad"],
  ["owner_change_balance", "Owner can change wallet balances", 30, "bad"],
  ["selfdestruct", "Contract can self-destruct", 20, "bad"],
  ["external_call", "Contract makes external calls", 8, "warn"],
  ["is_proxy", "Upgradeable proxy: code can change later", 10, "warn"],
  ["transfer_pausable", "Transfers can be paused", 15, "warn"],
  ["is_blacklisted", "Owner can blacklist wallets", 8, "warn"],
  ["slippage_modifiable", "Tax can be changed by the owner", 15, "warn"],
  ["trading_cooldown", "Trading cooldown between trades", 5, "warn"],
  ["anti_whale_modifiable", "Max-wallet limit can be changed", 5, "warn"],
];

/** EVM and Tron from GoPlus and honeypot.is. Either may be missing; the errors say which. */
export function securityEvm(
  chain: string,
  address: string,
  gp: GoPlusToken | null,
  hp: HoneypotResult | null,
  errors: { gp?: string; hp?: string },
): Engine {
  const e = new EngineBuilder("security");
  const g: SourceRef = { label: "GoPlus", url: LINKS.goplus(chain, address) };
  const h: SourceRef = { label: "honeypot.is", url: LINKS.honeypot(chain, address) };
  const yes = (k: string) => gp !== null && String(gp[k]) === "1";
  const hpIs = hp?.honeypotResult?.isHoneypot === true;

  if (yes("is_honeypot") || hpIs) {
    const who = [yes("is_honeypot") && "GoPlus", hpIs && "honeypot.is"].filter(Boolean).join(" and ");
    e.add("bad", "Honeypot: buyers cannot sell", `${who} flag it`, hpIs ? h : g, 100);
    e.critical = true;
  } else if (hp?.simulationSuccess) {
    const ha = hp.holderAnalysis;
    const extra = ha?.holders ? `, and ${ha.successful} of ${ha.holders} holder sells went through` : "";
    e.add("good", "Buy and sell simulation passed", `honeypot.is ran a test trade${extra}`, h);
  }
  if (yes("cannot_sell_all")) {
    e.add("bad", "Holders cannot sell their whole bag", "cannot_sell_all = 1", g, 40);
    e.critical = true;
  }
  if (yes("cannot_buy")) e.add("bad", "Buying is blocked", "cannot_buy = 1", g, 30);

  const tax = (k: string, hk: "buyTax" | "sellTax"): number | null => {
    const a = gp ? num(gp[k]) : null;
    const b = num(hp?.simulationResult?.[hk]);
    if (a === null && b === null) return null;
    return Math.max(a === null ? 0 : a * 100, b ?? 0);
  };
  const bt = tax("buy_tax", "buyTax");
  const st = tax("sell_tax", "sellTax");
  const taxSrc = hp?.simulationResult ? h : g;
  if (bt === null && st === null)
    e.add("info", "Not checked: buy and sell tax", "Neither source reported a tax", taxSrc);
  else if ((st ?? 0) >= 30) {
    e.add("bad", `Sell tax ${pct(st, 0)}`, "You lose almost a third or more on exit", taxSrc, 50);
    e.critical = true;
  } else if ((st ?? 0) > 10 || (bt ?? 0) > 10)
    e.add("warn", `High tax: buy ${pct(bt, 0)}, sell ${pct(st, 0)}`, "Over 10% eats any quick trade", taxSrc, 15);
  else if ((st ?? 0) > 0 || (bt ?? 0) > 0)
    e.add("warn", `Tax: buy ${pct(bt, 0)}, sell ${pct(st, 0)}`, "Small but not zero", taxSrc, 4);
  else e.add("good", "No buy or sell tax", "0% both ways", taxSrc);

  if (gp) {
    if (String(gp.is_open_source) === "0")
      e.add("bad", "Contract source is not verified", "Nobody can read what the contract does", g, 30);
    else if (String(gp.is_open_source) === "1") e.add("good", "Contract source is verified", "is_open_source = 1", g);
    for (const [k, text, p, tone] of EVM_CHECKS) if (yes(k)) e.add(tone, text, `${k} = 1`, g, p);
    const owner = String(gp.owner_address ?? "").toLowerCase();
    if (!owner || DEAD.has(owner)) e.add("good", "Ownership renounced", "Owner is the zero address", g);
    else e.add("info", "Contract has an owner", owner, g);
    const same = num(gp.honeypot_with_same_creator);
    if (same && same > 0)
      e.add(
        "warn",
        `Creator wallet linked to ${same} earlier honeypot${same > 1 ? "s" : ""}`,
        `honeypot_with_same_creator = ${same}`,
        g,
        8,
      );
  }
  if (hp?.summary?.risk)
    e.add("info", `honeypot.is risk: ${hp.summary.risk}`, `Level ${hp.summary.riskLevel ?? "n/a"}`, h);
  if (errors.gp) e.add("info", "Not checked: GoPlus", `${errors.gp}. Scored on honeypot.is alone.`, g);
  if (errors.hp) e.add("info", "Not checked: honeypot.is", `${errors.hp}. Scored on GoPlus alone.`, h);
  return e.done();
}
