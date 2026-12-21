"use client";

import { useCallback, useState } from "react";
import { FileText } from "lucide-react";
import { CvCard, CvDropzone } from "@/components/cv/CvBits";
import { SectionCard } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Alert, EmptyState, Skeleton } from "@/components/ui/Feedback";
import { PageHeader } from "@/components/ui/Visuals";
import { useAppConfig } from "@/hooks/useAppConfig";
import { useAsyncData } from "@/hooks/useAsyncData";
import { usePolling } from "@/hooks/usePolling";
import { getErrorMessage } from "@/lib/api/errors";
import { cvService } from "@/services";
import type { Cv } from "@/types";

export default function CvPage() {
  const config = useAppConfig();
  const load = useCallback(() => cvService.list(), []);
  const { data, loading, error, reload, refresh } = useAsyncData(load);

  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Cv | null>(null);

  // Tant qu'un CV est en cours d'analyse, on interroge régulièrement le serveur.
  usePolling(refresh, config.pollingIntervalSeconds * 1000, data?.some((cv) => cv.status === "ANALYZING") ?? false);

  const handleUpload = async (file: File) => {
    setActionError(null);
    setUploading(true);
    try {
      await cvService.upload(file);
      reload();
    } catch (e) {
      setActionError(getErrorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const handleRetry = async (cv: Cv) => {
    setActionError(null);
    setBusyId(cv.id);
    try {
      await cvService.retry(cv.id);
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
      await cvService.remove(toDelete.id);
      setToDelete(null);
      reload();
    } catch (e) {
      setActionError(getErrorMessage(e));
      setToDelete(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader title="Mes CV" description="Importez votre CV : ses informations servent à personnaliser vos questions d'entretien." />

      <div className="space-y-5">
        <SectionCard title="Importer un CV" description="Le contenu de votre CV n'est utilisé que pour vos propres simulations.">
          <CvDropzone maxSizeMb={config.maxPdfSizeMb} uploading={uploading} onFile={handleUpload} />
        </SectionCard>

        {actionError && <Alert tone="danger">{actionError}</Alert>}

        <SectionCard title="CV importés" icon={<FileText className="size-4.5" />}>
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          ) : error ? (
            <Alert tone="danger" title="Impossible de charger vos CV">
              {getErrorMessage(error)}
            </Alert>
          ) : data && data.length > 0 ? (
            <ul className="space-y-3">
              {data.map((cv) => (
                <CvCard key={cv.id} cv={cv} busy={busyId === cv.id} onDelete={setToDelete} onRetry={handleRetry} />
              ))}
            </ul>
          ) : (
            <EmptyState icon={<FileText className="size-6" />} title="Aucun CV pour le moment" description="Déposez un fichier PDF ci-dessus pour commencer." />
          )}
        </SectionCard>
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        danger
        title="Supprimer ce CV ?"
        description={
          <>
            Le fichier <strong className="text-white">{toDelete?.originalFilename}</strong> et les informations extraites seront supprimés. Vos simulations
            existantes sont conservées.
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
