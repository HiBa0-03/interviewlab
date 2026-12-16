"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { Spinner } from "@/components/ui/Feedback";

function FullScreenLoader({ label }: { label: string }) {
  return (
    <div className="grid min-h-dvh place-items-center">
      <Spinner label={label} />
    </div>
  );
}

/** Réserve une page aux utilisateurs connectés : sinon, redirection vers /login. */
export function AuthGuard({ children }: { children: ReactNode }) {
  const { status, signedOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status !== "anonymous") return;
    // Déconnexion volontaire : retour à la connexion. Session absente ou expirée : connexion, puis retour sur la page demandée.
    router.replace(signedOut ? "/login" : `/login?next=${encodeURIComponent(pathname)}`);
  }, [status, signedOut, router, pathname]);

  if (status !== "authenticated") return <FullScreenLoader label="Vérification de la session…" />;
  return <>{children}</>;
}

/** Pour /login et /register : un utilisateur déjà connecté est renvoyé vers la page d'accueil. */
export function GuestGuard({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "authenticated") router.replace("/home");
  }, [status, router]);

  if (status === "authenticated") return <FullScreenLoader label="Redirection…" />;
  return <>{children}</>;
}
