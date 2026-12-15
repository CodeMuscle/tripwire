"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

const Tabs = TabsPrimitive.Root;

/** Segmented control: the selected segment is a tangerine fill with ink on it. A long row scrolls sideways. */
function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn("border-rule bg-paper-2 flex max-w-full gap-1 overflow-x-auto rounded-md border p-1", className)}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "text-muted-foreground hover:text-ink data-[state=active]:bg-signal data-[state=active]:text-signal-ink min-h-8 shrink-0 cursor-pointer rounded-[4px] px-3 text-sm font-medium whitespace-nowrap transition-colors duration-[var(--dur-micro)]",
        className,
      )}
      {...props}
    />
  );
}

const TabsContent = TabsPrimitive.Content;

export { Tabs, TabsList, TabsTrigger, TabsContent };
