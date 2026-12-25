import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/ui/sonner";
import { fontVariables } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  // The share image needs a full address. The icons, manifest and share image are the files next to this one.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://mizan-sable-five.vercel.app"),
  title: { default: "Mizan AI", template: "%s · Mizan AI" },
  description:
    "Plateforme de gestion de cabinet d'avocats assistée par l'intelligence artificielle.",
};

export const viewport: Viewport = { themeColor: "#FAFAF9" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${fontVariables} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <Toaster position="top-right" />
      </body>
    </html>
  );
}
