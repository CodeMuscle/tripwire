import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { Trending } from "@/components/trending/trending";

export const metadata: Metadata = { title: "Trending shortlist, Tripwire" };

export default function TrendingPage() {
  return (
    <Suspense fallback={<PageSkeleton panels={[360]} label="Loading the trending shortlist" />}>
      <Trending />
    </Suspense>
  );
}
