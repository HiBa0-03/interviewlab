"use client";

import dynamic from "next/dynamic";
import { Component, type ReactNode } from "react";
import { Ear, MessageCircle, UserRound } from "lucide-react";
import { cn } from "@/lib/cn";
import type { AvatarState } from "@/types";

const STATE_INFO: Record<AvatarState, { label: string; dot: string }> = {
  IDLE: { label: "En attente", dot: "bg-night-300" },
  SPEAKING: { label: "Le recruteur parle", dot: "bg-violet-400" },
  LISTENING: { label: "À vous de répondre", dot: "bg-sky-300" },
};

/** Affichage de secours si WebGL n'est pas disponible. */
function AvatarFallback({ message }: { message: string }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_50%_45%,rgba(124,58,237,0.25),transparent_60%)]">
      <div className="text-center text-slate-300">
        <span className="mx-auto mb-3 grid size-20 place-items-center rounded-full bg-gradient-to-br from-night-500/50 to-violet-600/50 ring-1 ring-white/10">
          <UserRound className="size-9" aria-hidden />
        </span>
        <p className="text-sm">{message}</p>
      </div>
    </div>
  );
}

// Le canvas 3D ne peut pas être rendu côté serveur : on le charge uniquement dans le navigateur.
const AvatarCanvas = dynamic(() => import("./AvatarCanvas"), {
  ssr: false,
  loading: () => <AvatarFallback message="Chargement de l'avatar…" />,
});

class AvatarErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) {
      return <AvatarFallback message="L'avatar 3D n'a pas pu s'afficher (WebGL requis). L'entretien fonctionne normalement : les questions restent lues et affichées." />;
    }
    return this.props.children;
  }
}

export function AvatarStage({ state, className, children }: { state: AvatarState; className?: string; children?: ReactNode }) {
  const info = STATE_INFO[state];
  return (
    <div className={cn("glass relative isolate overflow-hidden rounded-3xl", className)}>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_35%,rgba(52,82,196,0.35),transparent_65%)]" aria-hidden />
      <div className="absolute inset-0">
        <AvatarErrorBoundary>
          <AvatarCanvas state={state} />
        </AvatarErrorBoundary>
      </div>

      {/* Étiquette d'état */}
      <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full border border-white/10 bg-night-950/60 px-3 py-1.5 text-xs font-medium text-slate-100 backdrop-blur" role="status" aria-live="polite">
        <span className={cn("size-2 rounded-full", info.dot, state !== "IDLE" && "animate-pulse")} aria-hidden />
        {state === "SPEAKING" ? <MessageCircle className="size-3.5" aria-hidden /> : state === "LISTENING" ? <Ear className="size-3.5" aria-hidden /> : null}
        {info.label}
      </div>

      {/* Ondes sonores quand l'avatar parle */}
      {state === "SPEAKING" && (
        <div className="absolute right-4 top-4 flex h-6 items-end gap-0.5" aria-hidden>
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="h-full w-1 origin-bottom animate-wave rounded-full bg-violet-300" style={{ animationDelay: `${i * 110}ms` }} />
          ))}
        </div>
      )}

      <p className="absolute bottom-3 right-4 hidden text-[10px] uppercase tracking-wider text-slate-500 sm:block">Recruteur virtuel · avatar MetaPerson</p>
      {children}
    </div>
  );
}
