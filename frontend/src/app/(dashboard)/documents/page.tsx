import { Suspense } from "react";
import type { Metadata } from "next";
import { DocumentsView } from "@/components/documents/documents-view";

export const metadata: Metadata = { title: "Documents · Mizan AI" };

// Every role may upload (to the cases they are assigned to); the case picker only lists those.
export default function DocumentsPage() {
  return (
    // useSearchParams (the filters) needs a Suspense boundary to be prerendered.
    <Suspense>
      <DocumentsView canUpload />
    </Suspense>
  );
}
