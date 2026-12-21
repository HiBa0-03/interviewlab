import type { ReactNode } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  CircleDashed,
  Cpu,
  Keyboard,
  Lightbulb,
  MessageSquare,
  Mic,
  Minus,
  SkipForward,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { CRITERIA_LABELS, INTERVIEW_TYPE_LABELS, formatDate, formatScore, type Tone } from "@/lib/format";
import type { CriteriaScores, QuestionEvaluation, Report } from "@/types";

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

function scoreTone(score: number): Tone {
  if (score < 2.5) return "danger";
  if (score < 5) return "warning";
  if (score < 6.5) return "info";
  return "success";
}

function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      {children}
    </div>
  );
}

/** Détail d'une question : réponse, notes par critère justifiées, points couverts/manquants, exemple et conseil. */
export function EvaluationItem({ evaluation }: { evaluation: QuestionEvaluation }) {
  const voice = evaluation.mode === "VOICE";
  const skipped = evaluation.skipped || evaluation.answerQuality === "SKIPPED";
  const noAnswer = evaluation.answerQuality === "NO_ANSWER";
  return (
    <details className="group glass rounded-2xl open:border-violet-400/30">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet-500/15 font-display text-sm font-bold text-violet-200">
          {evaluation.orderNumber}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-white sm:text-base">{evaluation.questionText}</span>
        {evaluation.category && (
          <Badge tone="neutral" className="hidden md:inline-flex">
            {evaluation.category === "TECHNICAL" ? "Technique" : "RH"}
          </Badge>
        )}
        {skipped ? (
          <Badge tone="warning" className="hidden sm:inline-flex">
            <SkipForward className="size-3" aria-hidden /> Passée
          </Badge>
        ) : (
          <Badge tone={voice ? "violet" : "info"} className="hidden sm:inline-flex">
            {voice ? <Mic className="size-3" aria-hidden /> : <Keyboard className="size-3" aria-hidden />}
            {voice ? "Vocal" : "Écrit"}
          </Badge>
        )}
        <Badge tone={scoreTone(evaluation.scoreGlobal)}>{formatScore(evaluation.scoreGlobal)}/10</Badge>
        <span className="text-violet-300 transition group-open:rotate-90" aria-hidden>
          ›
        </span>
      </summary>
      <div className="space-y-4 border-t border-white/5 p-4 sm:p-5">
        <Block label="Question">
          <p className="text-sm text-slate-200">{evaluation.questionText}</p>
        </Block>
        <Block label={skipped ? "Votre réponse" : `Votre réponse (${voice ? "transcrite" : "écrite"})`}>
          <p className="whitespace-pre-line rounded-xl bg-night-900/60 p-3.5 text-sm text-slate-300">
            {skipped ? <em className="text-slate-500">Question passée : aucune réponse donnée.</em> : evaluation.answerContent || <em className="text-slate-500">Réponse vide.</em>}
          </p>
          {voice && !skipped && <p className="mt-1 text-xs text-slate-500">Les fautes éventuelles de transcription ne sont pas pénalisées.</p>}
        </Block>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CRITERIA_KEYS.map((key) => (
            <div key={key} className="rounded-xl border border-white/5 bg-white/[0.03] p-3">
              <p className="text-center font-display text-lg font-semibold text-white">{evaluation.scores[key]}/10</p>
              <p className="text-center text-xs text-slate-400">{CRITERIA_LABELS[key]}</p>
              {evaluation.justification?.[key] && <p className="mt-2 text-xs leading-snug text-slate-400">{evaluation.justification[key]}</p>}
            </div>
          ))}
        </div>
        <Block label="Commentaire">
          <p className="text-sm text-slate-300">{evaluation.feedback}</p>
        </Block>
        {((evaluation.coveredPoints?.length ?? 0) > 0 || (evaluation.missingPoints?.length ?? 0) > 0) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {evaluation.coveredPoints && evaluation.coveredPoints.length > 0 && (
              <Block label="Éléments présents">
                <ul className="space-y-1 text-sm text-slate-300">
                  {evaluation.coveredPoints.map((p) => (
                    <li key={p} className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden /> {p}
                    </li>
                  ))}
                </ul>
              </Block>
            )}
            {evaluation.missingPoints && evaluation.missingPoints.length > 0 && (
              <Block label="Éléments manquants">
                <ul className="space-y-1 text-sm text-slate-300">
                  {evaluation.missingPoints.map((p) => (
                    <li key={p} className="flex gap-2">
                      <CircleDashed className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden /> {p}
                    </li>
                  ))}
                </ul>
              </Block>
            )}
          </div>
        )}
        {evaluation.improvedAnswer && (
          <Block label={skipped || noAnswer ? "Exemple de réponse" : "Exemple de réponse améliorée"}>
            <p className="whitespace-pre-line rounded-xl border border-violet-400/20 bg-violet-500/5 p-3.5 text-sm text-slate-200">{evaluation.improvedAnswer}</p>
            <p className="mt-1 text-xs text-slate-500">Exemple indicatif construit à partir de votre réponse et de votre CV : adaptez-le à votre propre expérience.</p>
          </Block>
        )}
        {evaluation.advice && (
          <Block label="Conseil">
            <p className="flex gap-2 text-sm text-slate-300">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden /> {evaluation.advice}
            </p>
          </Block>
        )}
      </div>
    </details>
  );
}

/** Évaluations par dimension (technique, comportementale, communication), avec leur note quand elle existe. */
export function AssessmentCards({ report }: { report: Report }) {
  const cards = [
    { title: "Technique", score: report.technicalScore, text: report.technicalAssessment, icon: <Cpu className="size-4" aria-hidden /> },
    { title: "Comportemental", score: report.behavioralScore, text: report.behavioralAssessment, icon: <Users className="size-4" aria-hidden /> },
    { title: "Communication", score: report.communicationScore, text: report.communicationAssessment, icon: <MessageSquare className="size-4" aria-hidden /> },
  ].filter((c) => c.text || c.score != null);
  if (cards.length === 0) return null;
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {cards.map((c) => (
        <div key={c.title} className="glass rounded-2xl p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-semibold text-white">
              <span className="text-violet-300">{c.icon}</span> {c.title}
            </p>
            {c.score != null && <Badge tone={scoreTone(c.score)}>{formatScore(c.score)}/10</Badge>}
          </div>
          {c.text ? <p className="text-sm leading-relaxed text-slate-300">{c.text}</p> : <p className="text-sm text-slate-500">Pas de commentaire pour cette dimension.</p>}
        </div>
      ))}
    </div>
  );
}

/** Comparaison avec les simulations précédentes (score global et critères). */
export function HistoryComparison({ report }: { report: Report }) {
  const history = report.history ?? [];
  if (history.length === 0) {
    return <p className="text-sm text-slate-400">C&apos;est votre première simulation terminée : la comparaison apparaîtra après la prochaine.</p>;
  }
  const previous = history[0];
  const delta = Math.round((report.globalScore - previous.globalScore) * 10) / 10;
  const DeltaIcon = delta > 0 ? TrendingUp : delta < 0 ? TrendingDown : Minus;
  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2 text-sm text-slate-300">
        <DeltaIcon className={delta > 0 ? "size-4 text-emerald-300" : delta < 0 ? "size-4 text-rose-300" : "size-4 text-slate-400"} aria-hidden />
        {delta === 0
          ? "Score global identique à votre simulation précédente."
          : `${delta > 0 ? "+" : ""}${formatScore(delta)} point${Math.abs(delta) >= 2 ? "s" : ""} par rapport à votre simulation précédente (${formatScore(previous.globalScore)}/10).`}
        {previous.interviewType !== report.interviewType && <span className="text-xs text-slate-500">(type d&apos;entretien différent)</span>}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="py-2 pr-3 font-medium">Simulation</th>
              <th className="py-2 pr-3 font-medium">Global</th>
              {CRITERIA_KEYS.map((k) => (
                <th key={k} className="py-2 pr-3 font-medium">
                  {CRITERIA_LABELS[k]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 text-slate-300">
            <tr className="text-white">
              <td className="py-2 pr-3">Celle-ci</td>
              <td className="py-2 pr-3 font-semibold">{formatScore(report.globalScore)}</td>
              {CRITERIA_KEYS.map((k) => (
                <td key={k} className="py-2 pr-3">
                  {formatScore(report.criteriaScores[k])}
                </td>
              ))}
            </tr>
            {history.map((h) => (
              <tr key={h.simulationId}>
                <td className="py-2 pr-3">
                  <Link href={`/simulations/${h.simulationId}/report`} className="hover:text-white hover:underline">
                    {formatDate(h.completedAt)} · {INTERVIEW_TYPE_LABELS[h.interviewType]}
                  </Link>
                  <span className="block max-w-[14rem] truncate text-xs text-slate-500">{h.targetPosition}</span>
                </td>
                <td className="py-2 pr-3">{formatScore(h.globalScore)}</td>
                {CRITERIA_KEYS.map((k) => (
                  <td key={k} className="py-2 pr-3">
                    {h.criteriaScores ? formatScore(h.criteriaScores[k]) : "–"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
