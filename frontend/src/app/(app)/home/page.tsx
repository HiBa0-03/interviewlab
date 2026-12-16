"use client";

import { Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useAuth } from "@/hooks/useAuth";

export default function HomePage() {
  const { user } = useAuth();

  return (
    <>
      <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
        Bonjour {user?.firstName}, bienvenue sur <span className="text-gradient">InterviewLab</span>
      </h1>
      <p className="mt-3 max-w-2xl text-slate-400">
        Vous êtes connecté. Cette page d&apos;accueil sera complétée au fil des prochaines étapes du projet.
      </p>

      <Card glow="violet" className="mt-8 max-w-xl p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-white">Votre compte</h2>
        <ul className="mt-4 space-y-3 text-sm text-slate-300">
          <li className="flex items-center gap-3">
            <Mail className="size-4.5 text-violet-300" aria-hidden />
            {user?.email}
          </li>
          <li className="flex items-center gap-3">
            <ShieldCheck className="size-4.5 text-violet-300" aria-hidden />
            Session ouverte
          </li>
        </ul>
      </Card>

      <Button href="/cv" className="mt-6">
        Importer mon CV
      </Button>
    </>
  );
}
