import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata: Metadata = { title: "Inscription" };

export default function RegisterPage() {
  return (
    <AuthShell title="Créer votre compte" subtitle="Quelques secondes suffisent pour préparer votre prochain entretien." footer={null}>
      <RegisterForm />
    </AuthShell>
  );
}
