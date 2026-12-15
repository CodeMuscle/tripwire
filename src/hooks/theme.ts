"use client";

import { useSyncExternalStore } from "react";
import { LOOK_KEY, MODE_KEY } from "@/lib/theme-boot";
import { createStore, useStore } from "./store";

export type Mode = "system" | "light" | "dark";
export type Look = "console" | "vantage";

const isMode = (v: unknown): v is Mode => v === "system" || v === "light" || v === "dark";
const isLook = (v: unknown): v is Look => v === "console" || v === "vantage";

export const modeStore = createStore<Mode>(MODE_KEY, "system", (r) => (isMode(r) ? r : "system"));
export const lookStore = createStore<Look>(LOOK_KEY, "console", (r) => (isLook(r) ? r : "console"));

function systemDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Applies the stored mode and look to <html>. Call after any change. */
export function applyTheme() {
  const d = document.documentElement;
  const m = modeStore.get();
  d.classList.toggle("dark", m === "dark" || (m === "system" && systemDark()));
  if (lookStore.get() === "vantage") d.dataset.look = "vantage";
  else delete d.dataset.look;
}

export function setMode(m: Mode) {
  modeStore.set(m);
  applyTheme();
}
export function setLook(l: Look) {
  lookStore.set(l);
  applyTheme();
}

export const useMode = () => useStore(modeStore, "system");
export const useLook = () => useStore(lookStore, "console");

/** Watches <html> for the resolved scheme, so canvases (the price chart) can redraw in the right colours. */
function subscribeScheme(f: () => void) {
  const mo = new MutationObserver(f);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-look"] });
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const onMq = () => {
    if (modeStore.get() === "system") applyTheme();
  };
  mq.addEventListener("change", onMq);
  return () => {
    mo.disconnect();
    mq.removeEventListener("change", onMq);
  };
}
const schemeKey = () =>
  `${document.documentElement.classList.contains("dark") ? "dark" : "light"}:${document.documentElement.dataset.look ?? "console"}`;

/** "dark:console", "light:vantage" and so on; "light:console" on the server. */
export function useSchemeKey(): string {
  return useSyncExternalStore(subscribeScheme, schemeKey, () => "light:console");
}
