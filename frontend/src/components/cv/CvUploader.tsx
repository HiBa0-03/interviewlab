"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, FileUp, Upload } from "lucide-react";
import { Alert } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ApiError, getErrorMessage } from "@/lib/api/errors";
import { MAX_PDF_SIZE_MB } from "@/lib/env";
import { hasPdfSignature, validateCvFile } from "@/lib/validation";
import { cvService } from "@/services";

/** Importation d'un CV : choix du fichier PDF, contrôles, confirmation, message de résultat (F2, BF-03). */
export function CvUploader() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleSelect = async (selected: File | undefined) => {
    if (!selected) return;
    setSuccess(null);
    let problem = validateCvFile(selected, MAX_PDF_SIZE_MB);
    if (!problem && !(await hasPdfSignature(selected))) problem = "Ce fichier n'est pas un PDF valide : son contenu ne correspond pas au format PDF.";
    setError(problem);
    setFile(problem ? null : selected);
  };

  const handleUpload = async () => {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const saved = await cvService.upload(file);
      setSuccess(`Votre CV « ${saved.originalFilename ?? file.name} » a bien été importé.`);
      setFile(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        router.replace("/login?next=/cv");
        return;
      }
      if (e instanceof ApiError && e.status === 413) setError(`Le fichier dépasse la taille maximale de ${MAX_PDF_SIZE_MB} Mo.`);
      else setError(getErrorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card className="max-w-xl p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-violet-500/15 text-violet-300">
          <FileUp className="size-5" aria-hidden />
        </span>
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Importer votre CV</h2>
          <p className="text-sm text-slate-400">Format PDF uniquement · {MAX_PDF_SIZE_MB} Mo maximum</p>
        </div>
      </div>

      <div className="mt-5 space-y-4">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          aria-label="Choisir un fichier PDF"
          onChange={(e) => {
            void handleSelect(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button variant="secondary" icon={<FileText className="size-4" />} disabled={uploading} onClick={() => inputRef.current?.click()}>
          Choisir un CV
        </Button>

        <p className="text-sm text-slate-300" aria-live="polite">
          {file ? (
            <>
              Fichier sélectionné : <strong className="font-medium text-white">{file.name}</strong>
            </>
          ) : (
            <span className="text-slate-500">Aucun fichier sélectionné.</span>
          )}
        </p>

        {error && <Alert tone="danger" title="Fichier refusé">{error}</Alert>}
        {success && <Alert tone="success" title="Importation réussie">{success}</Alert>}

        <Button icon={<Upload className="size-4" />} disabled={!file} loading={uploading} onClick={handleUpload}>
          Importer mon CV
        </Button>
      </div>
    </Card>
  );
}
