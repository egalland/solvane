import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Solvane II · Clairière d’Ambre",
  description:
    "Choisis parmi neuf héros, explore trois donjons et défie les autres joueurs en combat tactique au tour par tour.",
  icons: { icon: "/favicon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
