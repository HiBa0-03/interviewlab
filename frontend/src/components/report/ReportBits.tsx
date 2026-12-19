import { Mic, Keyboard } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { CRITERIA_LABELS, formatScore } from "@/lib/format";
import type { CriteriaScores, QuestionEvaluation } from "@/types";

const CRITERIA_KEYS = Object.keys(CRITERIA_LABELS) as (keyof CriteriaScores)[];

/** Une barre par critère d'évaluation, notée sur 10. */
export function CriteriaBars({ scores }: { scores: CriteriaScores }) {
  return (
    <ul className="w-full space-y-3.5">
      {CRITERIA_KEYS.map((key) => (
        <li key={key}>
          <div className="mb-1.5 flex items-center justify-between text-sm">
            <span className="text-slate-300">{CRITERIA_LABELS[key]}</span>
            <span className="font-display font-semibold text-white">{formatScore(scores[key])}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${CRITERIA_LABELS[key]} : ${scores[key]} sur 10`}>
            <div className="h-full rounded-full bg-gradient-to-r from-night-400 to-violet-500" style={{ width: `${scores[key] * 10}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Détail d'une question : réponse du candidat, notes par critère et commentaire. */
export function EvaluationItem({ evaluation }: { evaluation: QuestionEvaluation }) {
  const voice = evaluation.mode === "VOICE";
  return (
    <details className="group glass rounded-2xl open:border-violet-400/30">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet-500/15 font-display text-sm font-bold text-violet-200">
          {evaluation.orderNumber}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-white sm:text-base">{evaluation.questionText}</span>
        <Badge tone={voice ? "violet" : "info"} className="hidden sm:inline-flex">
          {voice ? <Mic className="size-3" aria-hidden /> : <Keyboard className="size-3" aria-hidden />}
          {voice ? "Vocal" : "Écrit"}
        </Badge>
        <span className="font-display text-sm font-semibold text-white">{formatScore(evaluation.scoreGlobal)}</span>
        <span className="text-violet-300 transition group-open:rotate-90" aria-hidden>
          ›
        </span>
      </summary>
      <div className="space-y-4 border-t border-white/5 p-4 sm:p-5">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">Question</p>
          <p className="text-sm text-slate-200">{evaluation.questionText}</p>
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">Votre réponse ({voice ? "transcrite" : "écrite"})</p>
          <p className="whitespace-pre-line rounded-xl bg-night-900/60 p-3.5 text-sm text-slate-300">{evaluation.answerContent}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CRITERIA_KEYS.map((key) => (
            <div key={key} className="rounded-xl border border-white/5 bg-white/[0.03] p-3 text-center">
              <p className="font-display text-lg font-semibold text-white">{evaluation.scores[key]}/10</p>
              <p className="text-xs text-slate-400">{CRITERIA_LABELS[key]}</p>
            </div>
          ))}
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">Commentaire</p>
          <p className="text-sm text-slate-300">{evaluation.feedback}</p>
        </div>
      </div>
    </details>
  );
}
