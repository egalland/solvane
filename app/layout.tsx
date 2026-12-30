import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Solvane · Clairière d’Ambre",
  description:
    "Explore la clairière, crée ton héros et affronte monstres et joueurs dans un duel tactique au tour par tour.",
  icons: { icon: "/favicon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
