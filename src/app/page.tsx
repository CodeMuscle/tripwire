import { Suspense } from "react";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { Scanner } from "@/components/scan/scanner";

export default function ScanPage() {
  return (
    <Suspense fallback={<PageSkeleton panels={[180]} label="Loading the scanner" />}>
      <Scanner />
    </Suspense>
  );
}
