"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/Feedback";
import { useAuth } from "@/hooks/useAuth";

/** Point d'entrée : redirige vers la page d'accueil si l'utilisateur est connecté, sinon vers la connexion. */
export default function RootPage() {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "authenticated") router.replace("/home");
    else if (status === "anonymous") router.replace("/login");
  }, [status, router]);

  return (
    <div className="grid min-h-dvh place-items-center">
      <Spinner label="Chargement…" />
    </div>
  );
}
