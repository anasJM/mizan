import type { Metadata } from "next";
import { SemanticSearchView } from "@/components/search/semantic-search-view";

export const metadata: Metadata = { title: "Recherche · Mizan AI" };

// Every role: results only come from the cases the user can access (checked by the backend).
export default function SearchPage() {
  return <SemanticSearchView />;
}
