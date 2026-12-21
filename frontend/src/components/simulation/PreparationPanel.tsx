"use client";

import { useCallback, useState } from "react";
import { CircleCheck, Circle, LoaderCircle, Play, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Alert, Skeleton } from "@/components/ui/Feedback";
import { useAppConfig } from "@/hooks/useAppConfig";
import { useAsyncData } from "@/hooks/useAsyncData";
import { usePolling } from "@/hooks/usePolling";
import { getErrorMessage } from "@/lib/api/errors";
import { simulationService } from "@/services";

type StepState = "done" | "active" | "todo" | "failed";

function StepIcon({ state }: { state: StepState }) {
  if (state === "done") return <CircleCheck className="size-5 text-emerald-300" aria-label="Terminé" />;
  if (state === "active") return <LoaderCircle className="size-5 animate-spin text-violet-300" aria-label="En cours" />;
  if (state === "failed") return <XCircle className="size-5 text-rose-300" aria-label="Échec" />;
  return <Circle className="size-5 text-slate-600" aria-label="À venir" />;
}

/** Suivi de la préparation d'une simulation : génération des questions, puis bouton "Démarrer". */
export function PreparationPanel({ simulationId }: { simulationId: string }) {
  const config = useAppConfig();
  const load = useCallback(() => simulationService.get(simulationId), [simulationId]);
  const { data, error, refresh } = useAsyncData(load);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  const status = data?.status;
  usePolling(refresh, config.pollingIntervalSeconds * 1000, status === "GENERATING_QUESTIONS" || !data);

  const handleRetry = async () => {
    setRetryError(null);
    setRetrying(true);
    try {
      await simulationService.retry(simulationId);
      refresh();
    } catch (e) {
      setRetryError(getErrorMessage(e));
    } finally {
      setRetrying(false);
    }
  };

  const generating: StepState = status === "FAILED" ? "failed" : status === "GENERATING_QUESTIONS" || !status ? "active" : "done";
  const ready = status === "READY" || status === "IN_PROGRESS";

  return (
    <Card glow="violet" className="p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-white">État de la préparation</h2>
      {!data && !error ? (
        <div className="mt-4 space-y-3">
          <Skeleton className="h-6" />
          <Skeleton className="h-6" />
          <Skeleton className="h-6" />
        </div>
      ) : (
        <ol className="mt-4 space-y-3.5 text-sm">
          <li className="flex items-center gap-3 text-slate-200">
            <StepIcon state="done" /> CV analysé
          </li>
          <li className="flex items-center gap-3 text-slate-200">
            <StepIcon state={generating} /> Génération des questions personnalisées
          </li>
          <li className={ready ? "flex items-center gap-3 text-slate-200" : "flex items-center gap-3 text-slate-500"}>
            <StepIcon state={ready ? "done" : "todo"} /> Entretien prêt
          </li>
        </ol>
      )}

      {error != null && !data && (
        <Alert tone="danger" className="mt-4">
          {getErrorMessage(error)}
        </Alert>
      )}
      {status === "FAILED" && (
        <Alert
          tone="danger"
          title="La préparation a échoué"
          className="mt-4"
          action={
            <Button size="sm" variant="secondary" icon={<RotateCcw className="size-4" />} loading={retrying} onClick={handleRetry}>
              Réessayer
            </Button>
          }
        >
          {data?.errorMessage ?? "Une erreur est survenue pendant la génération des questions."}
        </Alert>
      )}
      {retryError && (
        <Alert tone="danger" className="mt-3">
          {retryError}
        </Alert>
      )}

      <Button href={ready ? `/simulations/${simulationId}` : undefined} disabled={!ready} size="lg" className="mt-6 w-full" icon={<Play className="size-4.5" />}>
        Démarrer l&apos;entretien
      </Button>
      <p className="mt-2 text-center text-xs text-slate-500">
        {ready ? "Vos questions sont prêtes." : "Le bouton s'activera quand les questions seront prêtes."}
      </p>
    </Card>
  );
}
