import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Solvane III · Le Val d’Ambre",
  description:
    "Explore quatre régions, rencontre les habitants du Val, combats les monstres et défie les autres joueurs en duel tactique.",
  icons: { icon: "/favicon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
