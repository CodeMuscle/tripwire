import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { Wallets } from "@/components/wallets/wallets";

export const metadata: Metadata = {
  description:
    "Your whale and KOL wallets: label the wallets you follow, import and export the list, and see when two or more of them buy the same coin.",
};

export default function WalletsPage() {
  return (
    <Suspense fallback={<PageSkeleton panels={[200, 260]} label="Loading your wallets" />}>
      <Wallets />
    </Suspense>
  );
}
