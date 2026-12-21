"use client";

import Link from "next/link";
import { ChevronRight, LoaderCircle, RotateCcw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { INTERVIEW_TYPE_LABELS, SIMULATION_STATUS, formatDate, formatScore } from "@/lib/format";
import type { SimulationSummary } from "@/types";

export function SimulationStatusBadge({ status }: { status: SimulationSummary["status"] }) {
  const { label, tone } = SIMULATION_STATUS[status];
  const loading = status === "GENERATING_QUESTIONS" || status === "EVALUATING";
  return (
    <Badge tone={tone}>
      {loading && <LoaderCircle className="size-3 animate-spin" aria-hidden />}
      {label}
    </Badge>
  );
}

/** Action principale selon l'état de la simulation. */
function PrimaryAction({ sim, onRetry, busy }: { sim: SimulationSummary; onRetry?: (sim: SimulationSummary) => void; busy?: boolean }) {
  switch (sim.status) {
    case "COMPLETED":
      return (
        <Button href={`/simulations/${sim.id}/report`} variant="secondary" size="sm" icon={<ChevronRight className="size-4" />} className="flex-row-reverse">
          Rapport
        </Button>
      );
    case "READY":
    case "IN_PROGRESS":
      return (
        <Button href={`/simulations/${sim.id}`} size="sm">
          {sim.status === "READY" ? "Démarrer" : "Continuer"}
        </Button>
      );
    case "GENERATING_QUESTIONS":
    case "EVALUATING":
      return (
        <Button href={`/simulations/${sim.id}`} variant="secondary" size="sm">
          Suivre
        </Button>
      );
    case "FAILED":
      return onRetry ? (
        <Button variant="secondary" size="sm" icon={<RotateCcw className="size-4" />} onClick={() => onRetry(sim)} disabled={busy}>
          Réessayer
        </Button>
      ) : null;
    default:
      return null;
  }
}

/** Ligne compacte (tableau de bord). */
export function SimulationCompactRow({ sim }: { sim: SimulationSummary }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.025] p-3.5 transition hover:border-white/15">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-white">{sim.targetPosition}</p>
        <p className="mt-0.5 text-xs text-slate-400">
          {formatDate(sim.createdAt)} · {INTERVIEW_TYPE_LABELS[sim.interviewType]}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {sim.globalScore !== undefined && <span className="hidden font-display text-sm font-semibold text-violet-200 sm:inline">{formatScore(sim.globalScore)} / 10</span>}
        <SimulationStatusBadge status={sim.status} />
        <PrimaryAction sim={sim} />
      </div>
    </li>
  );
}

/** Ligne complète (historique) : s'affiche en carte sur mobile et en tableau sur grand écran. */
export function SimulationRow({
  sim,
  busy,
  onDelete,
  onRetry,
}: {
  sim: SimulationSummary;
  busy?: boolean;
  onDelete: (sim: SimulationSummary) => void;
  onRetry: (sim: SimulationSummary) => void;
}) {
  return (
    <li className="glass rounded-2xl p-4 md:grid md:grid-cols-[minmax(0,1.6fr)_0.7fr_1fr_0.7fr_auto] md:items-center md:gap-4 md:px-5">
      <div className="min-w-0">
        <Link href={sim.status === "COMPLETED" ? `/simulations/${sim.id}/report` : `/simulations/${sim.id}`} className="block truncate font-medium text-white hover:text-violet-200">
          {sim.targetPosition}
        </Link>
        <p className="mt-0.5 text-xs text-slate-400">{formatDate(sim.createdAt)}</p>
      </div>
      <p className="mt-2 text-sm text-slate-300 md:mt-0">{INTERVIEW_TYPE_LABELS[sim.interviewType]}</p>
      <div className="mt-2 md:mt-0">
        <SimulationStatusBadge status={sim.status} />
      </div>
      <p className="mt-2 font-display text-sm font-semibold text-violet-200 md:mt-0">
        {sim.globalScore !== undefined ? `${formatScore(sim.globalScore)} / 10` : <span className="font-normal text-slate-500">—</span>}
      </p>
      <div className="mt-3 flex items-center gap-2 md:mt-0 md:justify-end">
        <PrimaryAction sim={sim} onRetry={onRetry} busy={busy} />
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Supprimer la simulation ${sim.targetPosition}`}
          icon={<Trash2 className="size-4 text-rose-300" />}
          onClick={() => onDelete(sim)}
          disabled={busy}
        />
      </div>
    </li>
  );
}
