"use client";

import { useRef, useState, type DragEvent } from "react";
import { Briefcase, FileText, FileUp, GraduationCap, LoaderCircle, RotateCcw, Trash2, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Feedback";
import { cn } from "@/lib/cn";
import { CV_STATUS, formatDateTime } from "@/lib/format";
import { validateCvFile } from "@/lib/validation";
import type { Cv, CvProfile } from "@/types";

export function CvStatusBadge({ status }: { status: Cv["status"] }) {
  const { label, tone } = CV_STATUS[status];
  return (
    <Badge tone={tone}>
      {status === "ANALYZING" && <LoaderCircle className="size-3 animate-spin" aria-hidden />}
      {label}
    </Badge>
  );
}

/** Zone de dépôt du CV : glisser-déposer ou sélection de fichier, avec contrôle du format et de la taille. */
export function CvDropzone({ maxSizeMb, uploading, onFile }: { maxSizeMb: number; uploading: boolean; onFile: (file: File) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const problem = validateCvFile(file, maxSizeMb);
    setError(problem);
    if (!problem) onFile(file);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    handleFile(event.dataTransfer.files[0]);
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition",
          dragging ? "border-violet-400 bg-violet-500/10" : "border-white/15 bg-white/[0.02] hover:border-violet-400/40",
        )}
      >
        <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-night-500/40 to-violet-600/40 text-violet-100 ring-1 ring-inset ring-white/10">
          {uploading ? <LoaderCircle className="size-6 animate-spin" aria-hidden /> : <FileUp className="size-6" aria-hidden />}
        </span>
        <p className="font-display text-base font-semibold text-white">{uploading ? "Envoi en cours…" : "Glissez votre CV ici"}</p>
        <p className="mt-1 text-sm text-slate-400">Format PDF uniquement · {maxSizeMb} Mo maximum</p>
        <Button variant="secondary" className="mt-5" disabled={uploading} onClick={() => inputRef.current?.click()}>
          Choisir un fichier
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          aria-label="Choisir un fichier PDF"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
    </div>
  );
}

/** Résumé du profil extrait du CV (compétences, expériences, formations, projets). */
export function CvProfileView({ profile }: { profile: CvProfile }) {
  return (
    <div className="space-y-5 rounded-xl border border-white/10 bg-night-900/50 p-4 sm:p-5">
      <section>
        <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
          <Wrench className="size-4 text-violet-300" aria-hidden /> Compétences
        </h4>
        <ul className="flex flex-wrap gap-2">
          {profile.skills.map((skill) => (
            <li key={skill} className="rounded-lg bg-violet-500/10 px-2.5 py-1 text-xs font-medium text-violet-200 ring-1 ring-inset ring-violet-400/20">
              {skill}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
          <Briefcase className="size-4 text-violet-300" aria-hidden /> Expériences
        </h4>
        <ul className="space-y-2.5">
          {profile.experiences.map((exp) => (
            <li key={exp.title + exp.period} className="text-sm">
              <p className="font-medium text-slate-100">
                {exp.title} <span className="font-normal text-slate-400">· {exp.company} · {exp.period}</span>
              </p>
              <p className="text-slate-400">{exp.description}</p>
            </li>
          ))}
        </ul>
      </section>
      <div className="grid gap-5 sm:grid-cols-2">
        <section>
          <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
            <GraduationCap className="size-4 text-violet-300" aria-hidden /> Formations
          </h4>
          <ul className="space-y-1.5 text-sm">
            {profile.education.map((edu) => (
              <li key={edu.degree + edu.period} className="text-slate-300">
                {edu.degree} <span className="text-slate-400">· {edu.institution} · {edu.period}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
            <FileText className="size-4 text-violet-300" aria-hidden /> Projets
          </h4>
          <ul className="space-y-1.5 text-sm">
            {profile.projects.map((project) => (
              <li key={project.name} className="text-slate-300">
                {project.name} <span className="text-slate-400">· {project.technologies.join(", ")}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

export function CvCard({
  cv,
  busy,
  onDelete,
  onRetry,
}: {
  cv: Cv;
  busy?: boolean;
  onDelete: (cv: Cv) => void;
  onRetry: (cv: Cv) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li className="glass rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-300">
            <FileText className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-white">{cv.originalFilename}</p>
            <p className="text-xs text-slate-400">Importé le {formatDateTime(cv.uploadedAt)}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CvStatusBadge status={cv.status} />
          {cv.status === "READY" && cv.profile && (
            <Button variant="secondary" size="sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
              {open ? "Masquer le profil" : "Voir le profil"}
            </Button>
          )}
          {cv.status === "FAILED" && (
            <Button variant="secondary" size="sm" icon={<RotateCcw className="size-4" />} onClick={() => onRetry(cv)} disabled={busy}>
              Réessayer
            </Button>
          )}
          <Button variant="ghost" size="sm" aria-label={`Supprimer ${cv.originalFilename}`} icon={<Trash2 className="size-4 text-rose-300" />} onClick={() => onDelete(cv)} disabled={busy} />
        </div>
      </div>
      {cv.status === "FAILED" && cv.errorMessage && (
        <Alert tone="danger" className="mt-3">
          {cv.errorMessage}
        </Alert>
      )}
      {open && cv.profile && (
        <div className="mt-4">
          <CvProfileView profile={cv.profile} />
        </div>
      )}
    </li>
  );
}
