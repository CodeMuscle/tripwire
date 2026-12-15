import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { Trending } from "@/components/trending/trending";

export const metadata: Metadata = {
  description:
    "The trending shortlist: GeckoTerminal's trending pools on each chain, run through plain liquidity, market cap, age, trade and volume filters.",
};

export default function TrendingPage() {
  return (
    <Suspense fallback={<PageSkeleton panels={[360]} label="Loading the trending shortlist" />}>
      <Trending />
    </Suspense>
  );
}
