"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AnalyzerScreen } from "@/components/screens";

function AnalyzerRoute() {
  const params = useSearchParams();
  return <AnalyzerScreen initialAsin={params.get("asin") ?? undefined} />;
}

export default function Page() {
  return (
    <Suspense fallback={<p>Loading analyzer…</p>}>
      <AnalyzerRoute />
    </Suspense>
  );
}
