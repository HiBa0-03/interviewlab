"use client";

import { Button } from "@/components/ui/Button";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-2xl font-semibold text-white">Un problème est survenu</h1>
        <p className="mt-2 text-sm text-slate-400">
          Une erreur inattendue s&apos;est produite. Vous pouvez réessayer ; si le problème continue, rechargez la page.
        </p>
        <Button onClick={reset} className="mt-6">
          Réessayer
        </Button>
      </div>
    </main>
  );
}
