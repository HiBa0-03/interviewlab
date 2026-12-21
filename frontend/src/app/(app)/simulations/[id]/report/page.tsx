"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback } from "react";
import { ArrowLeft, History, Lightbulb, ListChecks, ThumbsUp } from "lucide-react";
import { AssessmentCards, CriteriaBars, EvaluationItem, HistoryComparison } from "@/components/report/ReportBits";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, SectionCard } from "@/components/ui/Card";
import { Alert, EmptyState, Skeleton } from "@/components/ui/Feedback";
import { ScoreRing } from "@/components/ui/Visuals";
import { useAsyncData } from "@/hooks/useAsyncData";
import { getErrorMessage } from "@/lib/api/errors";
import { formatDateTime, interviewTypePhrase } from "@/lib/format";
import { simulationService } from "@/services";
import { FileX2 } from "lucide-react";

export default function ReportPage() {
  const { id } = useParams<{ id: string }>();
  const load = useCallback(async () => {
    const [simulation, report] = await Promise.all([simulationService.get(id), simulationService.getReport(id)]);
    return { simulation, report };
  }, [id]);
  const { data, loading, error } = useAsyncData(load);

  const back = (
    <Link href="/history" className="mb-5 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white">
      <ArrowLeft className="size-4" aria-hidden /> Retour à l&apos;historique
    </Link>
  );

  if (loading) {
    return (
      <>
        {back}
        <Skeleton className="mb-5 h-16" />
        <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </>
    );
  }

  if (error || !data) {
    return (
      <>
        {back}
        <EmptyState
          icon={<FileX2 className="size-6" />}
          title="Rapport indisponible"
          description={error ? getErrorMessage(error) : "Ce rapport n'existe pas."}
          action={<Button href="/history">Voir l&apos;historique</Button>}
        />
      </>
    );
  }

  const { simulation, report } = data;
  return (
    <>
      {back}
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">Rapport d&apos;évaluation</h1>
        <p className="mt-1 text-slate-400">
          {simulation.targetPosition} · {interviewTypePhrase(simulation.interviewType)} · {formatDateTime(report.generatedAt)}
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <Card glow="violet" className="flex flex-col items-center gap-6 p-6">
          <div className="text-center">
            <p className="mb-3 text-sm font-medium text-slate-300">Score global</p>
            <ScoreRing value={report.globalScore} label="Score global" />
            {report.level && (
              <p className="mt-3">
                <Badge tone="violet">Niveau indicatif : {report.level}</Badge>
              </p>
            )}
            <p className="mt-2 text-xs text-slate-500">Moyenne des notes des {report.evaluations.length} questions (chacune = moyenne des 4 critères).</p>
          </div>
          <CriteriaBars scores={report.criteriaScores} />
        </Card>

        <div className="space-y-5">
          <SectionCard title="Synthèse">
            <p className="text-sm leading-relaxed text-slate-300">{report.summary}</p>
            {(report.skippedQuestions ?? 0) > 0 && (
              <p className="mt-2 text-xs text-amber-300/90">
                {report.skippedQuestions} question{(report.skippedQuestions ?? 0) > 1 ? "s" : ""} passée{(report.skippedQuestions ?? 0) > 1 ? "s" : ""} (notée{(report.skippedQuestions ?? 0) > 1 ? "s" : ""} 0).
              </p>
            )}
          </SectionCard>
          <div className="grid gap-5 sm:grid-cols-2">
            <SectionCard title="Points forts" icon={<ThumbsUp className="size-4.5" />}>
              <ul className="list-disc space-y-2 pl-5 text-sm text-slate-300 marker:text-emerald-300">
                {report.strengths.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </SectionCard>
            <SectionCard title="Axes d'amélioration" icon={<Lightbulb className="size-4.5" />}>
              <ul className="list-disc space-y-2 pl-5 text-sm text-slate-300 marker:text-amber-300">
                {report.improvements.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </SectionCard>
          </div>
        </div>
      </div>

      <div className="mt-5">
        <AssessmentCards report={report} />
      </div>

      {report.recommendations && report.recommendations.length > 0 && (
        <SectionCard title="Recommandations pour votre prochaine simulation" icon={<ListChecks className="size-4.5" />} className="mt-5">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-300 marker:text-violet-300">
            {report.recommendations.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
        </SectionCard>
      )}

      <Alert tone="info" className="mt-5" title="Une évaluation indicative">
        Ce rapport est produit par une IA. Il vous aide à progresser mais ne constitue pas une mesure absolue de vos compétences et ne remplace pas l&apos;avis d&apos;un recruteur.
      </Alert>

      <h2 className="mb-3 mt-8 font-display text-xl font-semibold text-white">Détail par question</h2>
      <div className="space-y-3">
        {report.evaluations.map((evaluation) => (
          <EvaluationItem key={evaluation.questionId} evaluation={evaluation} />
        ))}
      </div>

      {report.history && (
        <SectionCard title="Votre progression" icon={<History className="size-4.5" />} className="mt-8">
          <HistoryComparison report={report} />
        </SectionCard>
      )}
    </>
  );
}
