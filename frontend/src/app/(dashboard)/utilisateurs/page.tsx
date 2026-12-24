import { Suspense } from "react";
import type { Metadata } from "next";
import { UsersView } from "@/components/users/users-view";

export const metadata: Metadata = { title: "Utilisateurs · Mizan AI" };

export default function UsersPage() {
  return (
    // useSearchParams (the filters) needs a Suspense boundary to be prerendered.
    <Suspense>
      <UsersView />
    </Suspense>
  );
}
