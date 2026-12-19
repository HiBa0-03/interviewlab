import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Connexion" };

export default function LoginPage() {
  return (
    <AuthShell title="Bon retour parmi nous" subtitle="Connectez-vous pour reprendre vos simulations d'entretien." footer={null}>
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
