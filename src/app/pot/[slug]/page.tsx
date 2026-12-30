import { Suspense } from "react";
import { PotLedgerClient } from "@/components/PotLedgerClient";

function PotLedgerSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="h-5 w-32 animate-pulse rounded bg-paper-deep" />
      <div className="mt-4 h-10 w-80 max-w-full animate-pulse rounded bg-paper-deep" />
      <div className="mt-8 h-56 animate-pulse rounded-xl border-[1.5px] border-rule bg-sheet" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.38fr_0.92fr]">
        <div className="h-96 animate-pulse rounded-xl border-[1.5px] border-rule bg-sheet" />
        <div className="h-96 animate-pulse rounded-xl border-[1.5px] border-rule bg-sheet" />
      </div>
    </div>
  );
}

export default function PotPage() {
  return (
    <Suspense fallback={<PotLedgerSkeleton />}>
      <PotLedgerClient />
    </Suspense>
  );
}
