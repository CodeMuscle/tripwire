"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { setMode, useMode, useSchemeKey, type Mode } from "@/hooks/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { id: Mode; label: string; Icon: typeof Sun }[] = [
  { id: "system", label: "System", Icon: Monitor },
  { id: "light", label: "Light", Icon: Sun },
  { id: "dark", label: "Dark", Icon: Moon },
];

/** Three icons, one per mode: System follows the device and keeps following it. */
export function ThemeToggle() {
  const mode = useMode();
  // Subscribing keeps <html> in step with the device while the mode is System.
  useSchemeKey();
  return (
    <div
      role="radiogroup"
      aria-label="Colour mode"
      className="border-rule bg-paper-3 inline-flex h-9 items-center gap-0.5 rounded-md border p-0.5"
    >
      {OPTIONS.map(({ id, label, Icon }) => {
        const on = mode === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            title={label}
            onClick={() => setMode(id)}
            className={cn(
              "inline-flex size-8 items-center justify-center rounded-[calc(var(--radius-pill)-2px)] transition-colors duration-[var(--dur-micro)]",
              on ? "bg-paper-2 text-ink shadow-sm" : "text-muted-foreground hover:text-ink",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            <span className="sr-only">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
