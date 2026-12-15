import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { Wallets } from "@/components/wallets/wallets";

export const metadata: Metadata = { title: "Your wallets, Tripwire" };

export default function WalletsPage() {
  return (
    <Suspense fallback={<PageSkeleton panels={[200, 260]} label="Loading your wallets" />}>
      <Wallets />
    </Suspense>
  );
}
