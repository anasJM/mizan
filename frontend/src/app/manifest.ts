import type { MetadataRoute } from "next";

// Lets browsers install Mizan AI as an app (Chrome, Edge, Android), with the brand icon and colours.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mizan AI",
    short_name: "Mizan",
    description:
      "Plateforme de gestion de cabinet d'avocats assistée par l'intelligence artificielle.",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#FAFAF9",
    theme_color: "#064E3B",
    icons: [
      { src: "/brand/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/brand/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
