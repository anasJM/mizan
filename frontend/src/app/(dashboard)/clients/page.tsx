import { Suspense } from "react";
import type { Metadata } from "next";
import { ClientsView } from "@/components/clients/clients-view";

export const metadata: Metadata = { title: "Clients · Mizan AI" };

export default function ClientsPage() {
  return (
    // useSearchParams (the filters) needs a Suspense boundary to be prerendered.
    <Suspense>
      <ClientsView />
    </Suspense>
  );
}
