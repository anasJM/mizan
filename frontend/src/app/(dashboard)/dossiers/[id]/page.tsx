import type { Metadata } from "next";
import { CaseDetail } from "@/components/cases/case-detail";

export const metadata: Metadata = { title: "Dossier · Mizan AI" };

// The client component reads the id with useParams() and loads the case itself.
export default function CasePage() {
  return <CaseDetail />;
}
