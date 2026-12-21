import type { ReactNode } from "react";
import {
  ArrowRight,
  Brain,
  ClipboardCheck,
  FileUp,
  History,
  Keyboard,
  Lock,
  Mic,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserRound,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

function SectionTitle({ id, eyebrow, title, children }: { id?: string; eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div id={id} className="mx-auto mb-12 max-w-2xl scroll-mt-24 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">{eyebrow}</p>
      <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">{title}</h2>
      {children && <p className="mt-4 text-slate-400">{children}</p>}
    </div>
  );
}

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: FileUp, title: "Importez votre CV", text: "Déposez un PDF : vos compétences, expériences, formations et projets sont repérés pour personnaliser l'entretien." },
  { icon: SlidersHorizontal, title: "Configurez l'entretien", text: "Choisissez un type d'entretien (technique, RH ou mixte) et indiquez le poste que vous visez." },
  { icon: Mic, title: "Passez la simulation", text: "Le recruteur virtuel pose ses questions à voix haute. Vous répondez à l'oral ou au clavier." },
  { icon: ClipboardCheck, title: "Consultez votre rapport", text: "Scores par critère, points forts, axes d'amélioration et commentaires question par question." },
];

export function HowItWorks() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
      <SectionTitle id="fonctionnement" eyebrow="Fonctionnement" title="De votre CV au rapport, en quatre étapes">
        Un parcours simple et guidé, pensé pour s&apos;entraîner sereinement avant le vrai entretien.
      </SectionTitle>
      <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <Card className="relative h-full p-6 transition hover:border-violet-400/30">
              <span className="absolute right-5 top-4 font-display text-5xl font-bold text-white/[0.05]">{index + 1}</span>
              <span className="mb-4 grid size-11 place-items-center rounded-xl bg-gradient-to-br from-night-500/40 to-violet-600/40 text-violet-100 ring-1 ring-inset ring-white/10">
                <step.icon className="size-5" aria-hidden />
              </span>
              <h3 className="font-display text-lg font-semibold text-white">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{step.text}</p>
            </Card>
          </li>
        ))}
      </ol>
    </section>
  );
}

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Brain, title: "Questions personnalisées", text: "Générées à partir de votre CV, du poste visé et du type d'entretien choisi." },
  { icon: UserRound, title: "Recruteur virtuel en 3D", text: "Un avatar présent à l'écran qui pose les questions et donne vie à la simulation." },
  { icon: Volume2, title: "Questions lues à voix haute", text: "Chaque question est dite par l'avatar et reste affichée à l'écran." },
  { icon: Mic, title: "Réponse vocale", text: "Répondez au micro : votre réponse est transformée en texte pour l'évaluation." },
  { icon: Keyboard, title: "Réponse écrite", text: "Préférez le clavier ? Les deux modes sont évalués exactement de la même manière." },
  { icon: History, title: "Historique des simulations", text: "Retrouvez vos rapports passés et mesurez vos progrès au fil des essais." },
];

export function Features() {
  return (
    <section className="relative border-y border-white/5 bg-night-900/30">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <SectionTitle id="fonctionnalites" eyebrow="Fonctionnalités" title="Tout ce qu'il faut pour s'entraîner efficacement">
          Une plateforme complète, centrée sur l&apos;essentiel.
        </SectionTitle>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <Card key={feature.title} className="group p-6 transition hover:-translate-y-0.5 hover:border-violet-400/30">
              <span className="mb-4 grid size-11 place-items-center rounded-xl bg-violet-500/15 text-violet-300 transition group-hover:bg-violet-500/25">
                <feature.icon className="size-5" aria-hidden />
              </span>
              <h3 className="font-display text-base font-semibold text-white">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{feature.text}</p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Privacy() {
  const items: { icon: LucideIcon; title: string; text: string }[] = [
    { icon: ShieldCheck, title: "Modèle de langage local", text: "La conception prévoit l'exécution du modèle sur la machine du projet (Ollama), sans envoi de votre CV à un service d'IA externe." },
    { icon: Lock, title: "Audio non conservé", text: "Seul le texte de vos réponses est enregistré. Les fichiers audio temporaires sont supprimés après traitement." },
    { icon: Trash2, title: "Vos données vous appartiennent", text: "Supprimez à tout moment un CV, une simulation ou votre compte entier." },
  ];
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
      <SectionTitle id="confidentialite" eyebrow="Confidentialité" title="Conçu pour protéger vos données personnelles">
        Un CV contient des informations sensibles. InterviewLab limite leur usage à votre simulation.
      </SectionTitle>
      <div className="grid gap-5 md:grid-cols-3">
        {items.map((item) => (
          <Card key={item.title} className="p-6">
            <item.icon className="mb-4 size-6 text-night-300" aria-hidden />
            <h3 className="font-display text-base font-semibold text-white">{item.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.text}</p>
          </Card>
        ))}
      </div>
    </section>
  );
}

const FAQ = [
  { q: "Faut-il un compte pour utiliser InterviewLab ?", a: "Oui. Le compte protège vos CV, vos simulations et vos rapports : vous seul y avez accès." },
  { q: "Dois-je obligatoirement parler au micro ?", a: "Non. Pour chaque question, vous choisissez de répondre à l'oral ou au clavier. Les deux modes sont évalués de la même façon." },
  { q: "L'évaluation est-elle un jugement définitif ?", a: "Non. L'évaluation produite par l'IA est indicative : elle vous aide à progresser, mais ne mesure pas de façon absolue vos compétences." },
  { q: "Puis-je reprendre un entretien interrompu ?", a: "Dans cette première version, un entretien interrompu ne peut pas être repris : il reste dans votre historique, sans rapport." },
];

export function Faq() {
  return (
    <section className="mx-auto max-w-3xl px-4 pb-20 sm:px-6">
      <SectionTitle id="faq" eyebrow="FAQ" title="Questions fréquentes" />
      <div className="space-y-3">
        {FAQ.map((item) => (
          <details key={item.q} className="group glass rounded-2xl px-5 py-4 open:border-violet-400/30">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-white [&::-webkit-details-marker]:hidden">
              {item.q}
              <span className="text-violet-300 transition group-open:rotate-45" aria-hidden>
                +
              </span>
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function CtaBand() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
      <div className="glass glow-violet relative overflow-hidden rounded-3xl px-6 py-12 text-center sm:px-12">
        <div className="pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full bg-violet-600/25 blur-3xl" aria-hidden />
        <h2 className="relative font-display text-3xl font-bold text-white sm:text-4xl">Prêt(e) pour votre prochain entretien ?</h2>
        <p className="relative mx-auto mt-3 max-w-xl text-slate-300">Créez votre compte, importez votre CV et lancez votre première simulation en quelques minutes.</p>
        <div className="relative mt-7 flex justify-center">
          <Button href="/register" size="lg" icon={<ArrowRight className="size-5" />} className="flex-row-reverse">
            Créer mon compte
          </Button>
        </div>
      </div>
    </section>
  );
}
