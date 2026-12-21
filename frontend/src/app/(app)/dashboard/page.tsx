"use client";

import Link from "next/link";
import { useCallback } from "react";
import { ArrowRight, CircleCheck, Circle, FileText, History, PlayCircle } from "lucide-react";
import { CvStatusBadge } from "@/components/cv/CvBits";
import { SimulationCompactRow } from "@/components/history/SimulationBits";
import { Button } from "@/components/ui/Button";
import { Card, SectionCard } from "@/components/ui/Card";
import { Alert, EmptyState, Skeleton } from "@/components/ui/Feedback";
import { PageHeader } from "@/components/ui/Visuals";
import { useAppConfig } from "@/hooks/useAppConfig";
import { useAsyncData } from "@/hooks/useAsyncData";
import { useAuth } from "@/hooks/useAuth";
import { usePolling } from "@/hooks/usePolling";
import { getErrorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { cvService, simulationService } from "@/services";

export default function DashboardPage() {
  const { user } = useAuth();
  const config = useAppConfig();
  const loadCvs = useCallback(() => cvService.list(), []);
  const loadSims = useCallback(() => simulationService.list({ page: 0, size: 5 }), []);
  const cvs = useAsyncData(loadCvs);
  const sims = useAsyncData(loadSims);

  const analyzing = cvs.data?.some((cv) => cv.status === "ANALYZING") ?? false;
  const inProgress = sims.data?.items.some((s) => s.status === "GENERATING_QUESTIONS" || s.status === "EVALUATING") ?? false;
  usePolling(cvs.refresh, config.pollingIntervalSeconds * 1000, analyzing);
  usePolling(sims.refresh, config.pollingIntervalSeconds * 1000, inProgress);

  const hasReadyCv = cvs.data?.some((cv) => cv.status === "READY") ?? false;
  const hasSimulation = (sims.data?.totalItems ?? 0) > 0;
  const hasReport = sims.data?.items.some((s) => s.status === "COMPLETED") ?? false;

  const steps = [
    { label: "Importer un CV et attendre son analyse", done: hasReadyCv },
    { label: "Lancer une simulation d'entretien", done: hasSimulation },
    { label: "Consulter votre premier rapport", done: hasReport },
  ];

  return (
    <>
      <PageHeader
        title={`Bonjour ${user?.firstName ?? ""} 👋`}
        description="Voici l'essentiel pour préparer votre prochain entretien."
        action={
          <Button href="/simulations/new" icon={<PlayCircle className="size-4.5" />}>
            Nouvelle simulation
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Parcours */}
        <Card glow="violet" className="p-5 sm:p-6 lg:col-span-1">
          <h2 className="font-display text-lg font-semibold text-white">Votre parcours</h2>
          <ol className="mt-4 space-y-3">
            {steps.map((step, index) => (
              <li key={step.label} className="flex items-start gap-3 text-sm">
                {step.done ? (
                  <CircleCheck className="mt-0.5 size-5 shrink-0 text-emerald-300" aria-label="Terminé" />
                ) : (
                  <Circle className="mt-0.5 size-5 shrink-0 text-slate-500" aria-label="À faire" />
                )}
                <span className={cn(step.done ? "text-slate-400 line-through decoration-slate-600" : "text-slate-200")}>
                  <span className="mr-1.5 text-slate-500">{index + 1}.</span>
                  {step.label}
                </span>
              </li>
            ))}
          </ol>
          {cvs.loading ? null : !hasReadyCv ? (
            <Button href="/cv" className="mt-6 w-full">
              Importer mon CV
            </Button>
          ) : (
            <Button href="/simulations/new" className="mt-6 w-full">
              Lancer une simulation
            </Button>
          )}
        </Card>

        {/* CV */}
        <SectionCard
          title="Mes CV"
          icon={<FileText className="size-4.5" />}
          className="lg:col-span-2"
          action={
            <Link href="/cv" className="inline-flex items-center gap-1 text-sm text-violet-300 hover:text-violet-200">
              Gérer <ArrowRight className="size-4" aria-hidden />
            </Link>
          }
        >
          {cvs.loading ? (
            <div className="space-y-2">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          ) : cvs.error ? (
            <Alert tone="danger">{getErrorMessage(cvs.error)}</Alert>
          ) : cvs.data && cvs.data.length > 0 ? (
            <ul className="space-y-2">
              {cvs.data.slice(0, 3).map((cv) => (
                <li key={cv.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.025] p-3.5">
                  <span className="truncate text-sm font-medium text-white">{cv.originalFilename}</span>
                  <CvStatusBadge status={cv.status} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<FileText className="size-6" />}
              title="Aucun CV importé"
              description="Importez votre CV au format PDF pour obtenir des questions adaptées à votre profil."
              action={<Button href="/cv">Importer un CV</Button>}
            />
          )}
        </SectionCard>
      </div>

      {/* Dernières simulations */}
      <SectionCard
        title="Dernières simulations"
        icon={<History className="size-4.5" />}
        className="mt-5"
        action={
          <Link href="/history" className="inline-flex items-center gap-1 text-sm text-violet-300 hover:text-violet-200">
            Tout l&apos;historique <ArrowRight className="size-4" aria-hidden />
          </Link>
        }
      >
        {sims.loading ? (
          <div className="space-y-2">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : sims.error ? (
          <Alert tone="danger">{getErrorMessage(sims.error)}</Alert>
        ) : sims.data && sims.data.items.length > 0 ? (
          <ul className="space-y-2">
            {sims.data.items.map((sim) => (
              <SimulationCompactRow key={sim.id} sim={sim} />
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<PlayCircle className="size-6" />}
            title="Aucune simulation pour le moment"
            description="Vos entretiens simulés et leurs rapports apparaîtront ici."
            action={<Button href="/simulations/new">Lancer ma première simulation</Button>}
          />
        )}
      </SectionCard>
    </>
  );
}
