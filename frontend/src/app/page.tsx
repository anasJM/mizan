import { redirect } from "next/navigation";

// "/" has no page of its own (proxy.ts already sends signed-out visitors to /login).
export default function Home() {
  redirect("/tableau-de-bord");
}
