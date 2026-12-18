import type { Metadata } from "next";
import { ClientDetail } from "@/components/clients/client-detail";

export const metadata: Metadata = { title: "Client · Mizan AI" };

// The client component reads the id with useParams() and loads the client itself.
export default function ClientPage() {
  return <ClientDetail />;
}
