import { Suspense } from "react";
import type { Metadata } from "next";
import { AssistantView } from "@/components/assistant/assistant-view";

export const metadata: Metadata = { title: "Assistant IA · Mizan AI" };

// Every role: answers only come from the cases the user can access (checked by the backend).
export default function AssistantPage() {
  return (
    // useSearchParams (the open conversation, ?c=) needs a Suspense boundary to be prerendered.
    <Suspense>
      <AssistantView />
    </Suspense>
  );
}
