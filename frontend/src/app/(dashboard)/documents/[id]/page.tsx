import { Suspense } from "react";
import type { Metadata } from "next";
import { DocumentDetail } from "@/components/documents/document-detail";

export const metadata: Metadata = { title: "Document · Mizan AI" };

// The client component reads the id with useParams() and loads the document itself.
export default function DocumentPage() {
  return (
    // useSearchParams (the cited passage, ?passage=) needs a Suspense boundary to be prerendered.
    <Suspense>
      <DocumentDetail />
    </Suspense>
  );
}
