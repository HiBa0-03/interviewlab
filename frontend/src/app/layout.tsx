import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/hooks/useAuth";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "InterviewLab – Simulez vos entretiens avec un recruteur virtuel 3D", template: "%s · InterviewLab" },
  description:
    "Plateforme intelligente de simulation et d'évaluation d'entretiens professionnels avec un avatar 3D. Projet de fin d'année EMSI.",
};

export const viewport: Viewport = {
  themeColor: "#050816",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
