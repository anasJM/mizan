import { Suspense } from "react";
import type { Metadata } from "next";
import { CasesView } from "@/components/cases/cases-view";

export const metadata: Metadata = { title: "Dossiers · Mizan AI" };

export default function CasesPage() {
  return (
    // useSearchParams (the filters) needs a Suspense boundary to be prerendered.
    <Suspense>
      <CasesView />
    </Suspense>
  );
}
