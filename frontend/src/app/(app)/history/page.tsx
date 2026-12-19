"use client";

import { useCallback, useState } from "react";
import { ChevronLeft, ChevronRight, History, PlayCircle } from "lucide-react";
import { SimulationRow } from "@/components/history/SimulationBits";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Alert, EmptyState, Skeleton } from "@/components/ui/Feedback";
import { PageHeader } from "@/components/ui/Visuals";
import { useAppConfig } from "@/hooks/useAppConfig";
import { useAsyncData } from "@/hooks/useAsyncData";
import { usePolling } from "@/hooks/usePolling";
import { getErrorMessage } from "@/lib/api/errors";
import { simulationService } from "@/services";
import type { SimulationSummary } from "@/types";

const PAGE_SIZE = 8;

export default function HistoryPage() {
  const config = useAppConfig();
  const [page, setPage] = useState(0);
  const load = useCallback(() => simulationService.list({ page, size: PAGE_SIZE }), [page]);
  const { data, loading, error, reload, refresh } = useAsyncData(load);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<SimulationSummary | null>(null);

  usePolling(
    refresh,
    config.pollingIntervalSeconds * 1000,
    data?.items.some((s) => s.status === "GENERATING_QUESTIONS" || s.status === "EVALUATING") ?? false,
  );

  const handleRetry = async (sim: SimulationSummary) => {
    setActionError(null);
    setBusyId(sim.id);
    try {
      await simulationService.retry(sim.id);
      reload();
    } catch (e) {
      setActionError(getErrorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setBusyId(toDelete.id);
    try {
      await simulationService.remove(toDelete.id);
      setToDelete(null);
      if (data && data.items.length === 1 && page > 0) setPage(page - 1);
      else reload();
    } catch (e) {
      setActionError(getErrorMessage(e));
      setToDelete(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Historique des simulations"
        description="Retrouvez vos entretiens passés et leurs rapports."
        action={
          <Button href="/simulations/new" icon={<PlayCircle className="size-4.5" />}>
            Nouvelle simulation
          </Button>
        }
      />

      {actionError && (
        <Alert tone="danger" className="mb-4">
          {actionError}
        </Alert>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : error ? (
        <Alert tone="danger" title="Impossible de charger l'historique">
          {getErrorMessage(error)}
        </Alert>
      ) : data && data.items.length > 0 ? (
        <>
          <div className="mb-2 hidden grid-cols-[minmax(0,1.6fr)_0.7fr_1fr_0.7fr_auto] gap-4 px-5 text-xs font-medium uppercase tracking-wider text-slate-500 md:grid">
            <span>Poste visé</span>
            <span>Type</span>
            <span>Statut</span>
            <span>Score</span>
            <span className="w-32" />
          </div>
          <ul className="space-y-3">
            {data.items.map((sim) => (
              <SimulationRow key={sim.id} sim={sim} busy={busyId === sim.id} onDelete={setToDelete} onRetry={handleRetry} />
            ))}
          </ul>
          {data.totalPages > 1 && (
            <nav aria-label="Pagination" className="mt-6 flex items-center justify-center gap-3">
              <Button variant="secondary" size="sm" icon={<ChevronLeft className="size-4" />} disabled={page === 0} onClick={() => setPage(page - 1)}>
                Précédent
              </Button>
              <span className="text-sm text-slate-400">
                Page {page + 1} sur {data.totalPages}
              </span>
              <Button variant="secondary" size="sm" disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)} className="flex-row-reverse" icon={<ChevronRight className="size-4" />}>
                Suivant
              </Button>
            </nav>
          )}
        </>
      ) : (
        <EmptyState
          icon={<History className="size-6" />}
          title="Votre historique est vide"
          description="Lancez votre première simulation pour retrouver ici vos entretiens et leurs rapports."
          action={<Button href="/simulations/new">Lancer une simulation</Button>}
        />
      )}

      <ConfirmDialog
        open={toDelete !== null}
        danger
        title="Supprimer cette simulation ?"
        description={
          <>
            La simulation <strong className="text-white">{toDelete?.targetPosition}</strong>, ses réponses et son rapport seront définitivement supprimés.
          </>
        }
        confirmLabel="Supprimer"
        loading={busyId !== null && toDelete !== null && busyId === toDelete.id}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}
