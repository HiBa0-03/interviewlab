import type { ReactNode } from "react";
import { Brain, Mic, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { DemoBanner } from "@/components/layout/DemoBanner";

const POINTS = [
  { icon: Brain, text: "Des questions adaptées à votre CV et au poste visé" },
  { icon: Mic, text: "Réponse vocale ou écrite, évaluées de la même manière" },
  { icon: ShieldCheck, text: "Des données qui restent sous votre contrôle" },
];

/** Mise en page des pages de connexion et d'inscription : panneau de présentation + formulaire. */
export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <DemoBanner />
      <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
        <aside className="relative hidden overflow-hidden border-r border-white/10 lg:block">
          <div className="bg-grid absolute inset-0" aria-hidden />
          <div className="pointer-events-none absolute -left-20 top-1/3 size-96 rounded-full bg-night-500/25 blur-3xl" aria-hidden />
          <div className="pointer-events-none absolute -right-10 bottom-10 size-80 rounded-full bg-violet-600/20 blur-3xl" aria-hidden />
          <div className="relative flex h-full flex-col justify-between p-12">
            <Logo />
            <div>
              <h2 className="font-display text-4xl font-bold leading-tight text-white">
                Votre prochain entretien commence <span className="text-gradient">ici</span>.
              </h2>
              <ul className="mt-8 space-y-4">
                {POINTS.map((point) => (
                  <li key={point.text} className="flex items-center gap-3 text-slate-300">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-300">
                      <point.icon className="size-4.5" aria-hidden />
                    </span>
                    {point.text}
                  </li>
                ))}
              </ul>
            </div>
            <p className="text-sm text-slate-500">Projet de fin d&apos;année · EMSI</p>
          </div>
        </aside>

        <main className="flex items-center justify-center px-4 py-10 sm:px-8">
          <div className="w-full max-w-md animate-fade-up">
            <div className="mb-8 lg:hidden">
              <Logo />
            </div>
            <h1 className="font-display text-3xl font-bold text-white">{title}</h1>
            <p className="mt-2 text-slate-400">{subtitle}</p>
            <div className="mt-8">{children}</div>
            <div className="mt-6 text-center text-sm text-slate-400">{footer}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
