import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** Chips: sentence case, untracked, a step smaller than the text beside them. */
const badgeVariants = cva(
  "inline-flex items-center gap-1 whitespace-nowrap rounded-[4px] px-1.5 py-px text-[13px] font-medium",
  {
    variants: {
      variant: {
        default: "bg-paper-3 text-ink-2",
        green: "bg-grass-soft text-grass",
        amber: "bg-amber-soft text-amber-ink",
        red: "bg-red-soft text-red",
        ink: "bg-ink text-paper-2",
        signal: "bg-signal text-signal-ink",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
