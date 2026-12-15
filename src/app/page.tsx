import { Suspense } from "react";
import { Scanner } from "@/components/scan/scanner";

export default function ScanPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>
      <Scanner />
    </Suspense>
  );
}
