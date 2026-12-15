import type { Metadata } from "next";
import { Suspense } from "react";
import { Wallets } from "@/components/wallets/wallets";

export const metadata: Metadata = { title: "Your wallets, Tripwire" };

export default function WalletsPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>
      <Wallets />
    </Suspense>
  );
}
