import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** Furrow's moulded keys: tangerine primary with ink text, white secondary, a lit top edge, sinks 1px when pressed. */
const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border font-medium transition-[background-color,border-color,transform] duration-[var(--dur-micro)] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "border-[color-mix(in_oklab,var(--color-signal)_78%,var(--color-ink))] bg-signal text-ink shadow-[inset_0_1px_0_color-mix(in_oklab,white_32%,transparent),inset_0_-1px_0_color-mix(in_oklab,var(--color-ink)_10%,transparent)] hover:bg-[color-mix(in_oklab,var(--color-signal)_90%,var(--color-ink))]",
        secondary:
          "border-rule bg-paper-2 text-ink shadow-[inset_0_1px_0_white,0_1px_1px_var(--color-rule)] hover:border-[var(--color-muted-ink)]",
        ghost: "border-transparent bg-transparent text-ink hover:bg-paper-3",
        link: "h-auto border-transparent p-0 text-ink underline underline-offset-4 hover:text-ink-2",
      },
      size: {
        default: "h-10 px-4 text-[15px]",
        sm: "h-8 px-3 text-sm",
        lg: "h-12 px-6 text-base",
      },
    },
    defaultVariants: { variant: "secondary", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  type,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="button"
      type={asChild ? undefined : (type ?? "button")}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
