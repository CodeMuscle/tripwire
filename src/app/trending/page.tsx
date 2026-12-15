import type { Metadata } from "next";
import { Suspense } from "react";
import { Trending } from "@/components/trending/trending";

export const metadata: Metadata = { title: "Trending shortlist, Tripwire" };

export default function TrendingPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>
      <Trending />
    </Suspense>
  );
}
