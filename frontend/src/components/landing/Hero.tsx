import { ArrowRight, Mic, ShieldCheck, Sparkles, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

/** Aperçu décoratif d'une salle d'entretien (illustration, pas l'avatar réel). */
function InterviewPreview() {
  return (
    <div className="relative mx-auto w-full max-w-lg animate-float">
      <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-night-500/30 via-transparent to-violet-600/30 blur-2xl" aria-hidden />
      <div className="glass glow-violet relative overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-rose-400/80" />
            <span className="size-2.5 rounded-full bg-amber-300/80" />
            <span className="size-2.5 rounded-full bg-emerald-400/80" />
          </div>
          <p className="text-xs text-slate-400">Entretien technique · Question 3 / 8</p>
          <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-medium text-violet-200">APERÇU</span>
        </div>

        <div className="relative grid h-64 place-items-center bg-[radial-gradient(circle_at_50%_40%,rgba(124,58,237,0.28),transparent_60%)]">
          <div className="absolute size-44 rounded-full border border-violet-400/30" aria-hidden />
          <div className="absolute size-56 rounded-full border border-night-400/20" aria-hidden />
          <svg viewBox="0 0 200 220" className="relative h-52" aria-hidden>
            <defs>
              <linearGradient id="hero-body" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#263d8f" />
                <stop offset="1" stopColor="#0e1736" />
              </linearGradient>
              <linearGradient id="hero-head" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#3452c4" />
                <stop offset="1" stopColor="#1b2b66" />
              </linearGradient>
            </defs>
            <ellipse cx="100" cy="200" rx="86" ry="46" fill="url(#hero-body)" />
            <rect x="88" y="126" width="24" height="26" rx="8" fill="#1b2b66" />
            <ellipse cx="100" cy="82" rx="46" ry="54" fill="url(#hero-head)" />
            <ellipse cx="100" cy="86" rx="35" ry="30" fill="#070c22" />
            <circle cx="86" cy="82" r="5" fill="#c4b5fd" />
            <circle cx="114" cy="82" r="5" fill="#c4b5fd" />
            <rect x="90" y="98" width="20" height="4" rx="2" fill="#5f7ce6" />
            <circle cx="100" cy="158" r="4" fill="#a78bfa" />
          </svg>
        </div>

        <div className="space-y-3 p-5">
          <div className="rounded-2xl rounded-tl-sm bg-white/[0.06] p-3.5 text-sm text-slate-200">
            <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-violet-300">
              <Volume2 className="size-3.5" aria-hidden /> Recruteur virtuel
            </p>
            Décrivez un projet récent dont vous êtes fier(ère). Quel était votre rôle ?
          </div>
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-night-500 to-violet-600 text-white">
              <Mic className="size-4.5" aria-hidden />
            </span>
            <div className="flex h-8 flex-1 items-center gap-1" aria-hidden>
              {[0.4, 0.8, 0.55, 1, 0.65, 0.9, 0.45, 0.75, 0.5, 0.85, 0.6, 0.35, 0.7, 0.5].map((h, i) => (
                <span
                  key={i}
                  className="w-1 flex-1 origin-center animate-wave rounded-full bg-gradient-to-t from-night-400 to-violet-400"
                  style={{ height: `${h * 100}%`, animationDelay: `${i * 90}ms` }}
                />
              ))}
            </div>
            <span className="text-xs tabular-nums text-slate-400">00:42</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="bg-grid pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-8 lg:pb-28">
        <div className="animate-fade-up">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/10 px-3.5 py-1.5 text-xs font-medium text-violet-200">
            <Sparkles className="size-3.5" aria-hidden />
            Simulation d&apos;entretiens assistée par IA
          </p>
          <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
            Entraînez-vous face à un <span className="text-gradient">recruteur virtuel</span> en 3D
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-300">
            Importez votre CV, répondez à l&apos;oral ou à l&apos;écrit à des questions adaptées à votre profil, puis recevez un rapport
            avec vos points forts et vos axes de progression.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button href="/register" size="lg" icon={<ArrowRight className="size-5" />} className="flex-row-reverse">
              Commencer gratuitement
            </Button>
            <Button href="#fonctionnement" size="lg" variant="secondary">
              Voir comment ça marche
            </Button>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-400">
            <li className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald-300" aria-hidden /> Évaluation indicative et transparente
            </li>
            <li className="flex items-center gap-2">
              <Mic className="size-4 text-violet-300" aria-hidden /> Réponse vocale ou écrite
            </li>
          </ul>
        </div>
        <InterviewPreview />
      </div>
    </section>
  );
}
