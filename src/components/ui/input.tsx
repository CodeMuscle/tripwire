import * as React from "react";
import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "border-input bg-paper-2 text-ink placeholder:text-muted-foreground aria-invalid:border-red flex h-10 w-full rounded-md border px-3 text-base outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-focus)] disabled:cursor-not-allowed disabled:opacity-55 sm:text-[15px]",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
