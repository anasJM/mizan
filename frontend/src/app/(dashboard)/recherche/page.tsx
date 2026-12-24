import { redirect } from "next/navigation";

// The search by meaning is now a mode of the assistant. Old links and bookmarks still work.
export default function SearchPage() {
  redirect("/assistant?mode=passages");
}
