import type { Metadata } from "next";
import { CasesView } from "@/components/cases/cases-view";

export const metadata: Metadata = { title: "Dossiers · Mizan AI" };

export default function CasesPage() {
  return <CasesView />;
}
