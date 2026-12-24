import type { Metadata } from "next";
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

/**
 * Inter has no Arabic letters. This font has only them (`unicode-range`): Latin text stays in Inter,
 * and a browser downloads the file only for a page with Arabic text. License: fonts/OFL.txt.
 */
const arabic = localFont({
  src: "./fonts/noto-sans-arabic.woff2",
  variable: "--font-arabic",
  weight: "400 700",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+0870-08FF, U+FB50-FDFF, U+FE70-FEFC" },
  ],
});

export const metadata: Metadata = {
  title: "Mizan AI",
  description:
    "Plateforme de gestion de cabinet d'avocats assistée par l'intelligence artificielle.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${inter.variable} ${arabic.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <Toaster position="top-right" />
      </body>
    </html>
  );
}
