"use client";

import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { Award, Briefcase, CheckCircle2, Circle, FileText, FileUp, GraduationCap, Heart, Languages, LoaderCircle, RotateCcw, Sparkles, Trash2, Wrench } from "lucide-react";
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

const ANALYSIS_STEPS: { key: NonNullable<Cv["analysisStep"]>; label: string }[] = [
  { key: "QUEUED", label: "En file d'attente" },
  { key: "EXTRACTING_TEXT", label: "Lecture du PDF et repérage des sections" },
  { key: "STRUCTURING", label: "Compléments par l'IA locale" },
  { key: "SAVING", label: "Enregistrement du profil" },
];

/** Progression de l'analyse (les étapes viennent du backend, l'étape IA n'a lieu que si nécessaire). */
export function CvAnalysisProgress({ step }: { step?: Cv["analysisStep"] }) {
  const current = Math.max(0, ANALYSIS_STEPS.findIndex((s) => s.key === (step ?? "QUEUED")));
  return (
    <ol className="mt-3 space-y-1.5 text-sm" aria-label="Progression de l'analyse du CV">
      {ANALYSIS_STEPS.map((s, i) => (
        <li key={s.key} className={cn("flex items-center gap-2", i < current ? "text-emerald-300" : i === current ? "text-white" : "text-slate-500")}>
          {i < current ? (
            <CheckCircle2 className="size-4" aria-hidden />
          ) : i === current ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : (
            <Circle className="size-4" aria-hidden />
          )}
          {s.label}
          {i === current && <span className="sr-only">(en cours)</span>}
        </li>
      ))}
      {step === "STRUCTURING" && <li className="pl-6 text-xs text-slate-400">Cette étape peut prendre une à deux minutes sur un ordinateur sans carte graphique.</li>}
    </ol>
  );
}

const METHOD_LABELS: Record<string, string> = {
  TEXT: "texte du PDF",
  OCR: "reconnaissance de caractères (PDF scanné)",
  TEXT_AI: "texte du PDF, complété par l'IA",
  OCR_AI: "OCR, complété par l'IA",
  CACHE: "CV identique déjà analysé",
};

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section>
      <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
        {icon} {title}
      </h4>
      {children}
    </section>
  );
}

function Chips({ items, tone = "violet" }: { items: string[]; tone?: "violet" | "slate" }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li
          key={item}
          className={cn(
            "rounded-lg px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
            tone === "violet" ? "bg-violet-500/10 text-violet-200 ring-violet-400/20" : "bg-white/5 text-slate-300 ring-white/10",
          )}
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

const iconClass = "size-4 text-violet-300";

/** Réalisations différentes de la description (évite d'afficher deux fois la même phrase). */
function otherThan(items: string[] | undefined, description: string): string[] {
  const norm = (v: string) => v.trim().replace(/[.\s]+$/, "").toLowerCase();
  return (items ?? []).filter((a) => norm(a) !== norm(description ?? ""));
}

/** Profil extrait du CV : toutes les sections reconnues (les sections vides ne sont pas affichées). */
export function CvProfileView({ profile, method }: { profile: CvProfile; method?: string }) {
  const groups = profile.skillGroups?.filter((g) => g.items.length > 0) ?? [];
  return (
    <div className="space-y-5 rounded-xl border border-white/10 bg-night-900/50 p-4 sm:p-5">
      {(profile.headline || profile.summary) && (
        <section className="text-sm">
          {profile.headline && <p className="font-medium text-white">{profile.headline}</p>}
          {profile.summary && <p className="mt-1 text-slate-400">{profile.summary}</p>}
        </section>
      )}
      {(groups.length > 0 || profile.skills.length > 0) && (
        <Section icon={<Wrench className={iconClass} aria-hidden />} title="Compétences techniques">
          {groups.length > 0 ? (
            <div className="space-y-2.5">
              {groups.map((g) => (
                <div key={g.category}>
                  <p className="mb-1 text-xs uppercase tracking-wide text-slate-400">{g.category}</p>
                  <Chips items={g.items} />
                </div>
              ))}
            </div>
          ) : (
            <Chips items={profile.skills} />
          )}
        </Section>
      )}
      {profile.softSkills && profile.softSkills.length > 0 && (
        <Section icon={<Sparkles className={iconClass} aria-hidden />} title="Savoir-être">
          <Chips items={profile.softSkills} tone="slate" />
        </Section>
      )}
      {profile.experiences.length > 0 && (
        <Section icon={<Briefcase className={iconClass} aria-hidden />} title="Expériences">
          <ul className="space-y-3">
            {profile.experiences.map((exp, i) => (
              <li key={`${exp.title}-${exp.period}-${i}`} className="text-sm">
                <p className="font-medium text-slate-100">
                  {exp.title}
                  <span className="font-normal text-slate-400">{[exp.company, exp.period].filter(Boolean).map((v) => ` · ${v}`).join("")}</span>
                </p>
                {exp.description && <p className="text-slate-400">{exp.description}</p>}
                {otherThan(exp.achievements, exp.description).length > 0 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-400">
                    {otherThan(exp.achievements, exp.description).map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                )}
                {exp.technologies && exp.technologies.length > 0 && <p className="mt-1 text-xs text-violet-200/80">{exp.technologies.join(" · ")}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {profile.projects.length > 0 && (
        <Section icon={<FileText className={iconClass} aria-hidden />} title="Projets">
          <ul className="space-y-3 text-sm">
            {profile.projects.map((project, i) => (
              <li key={`${project.name}-${i}`}>
                <p className="font-medium text-slate-100">
                  {project.name}
                  {project.period && <span className="font-normal text-slate-400"> · {project.period}</span>}
                </p>
                {project.description && <p className="text-slate-400">{project.description}</p>}
                {otherThan(project.achievements, project.description).length > 0 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-400">
                    {otherThan(project.achievements, project.description).map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                )}
                {project.technologies.length > 0 && <p className="mt-1 text-xs text-violet-200/80">{project.technologies.join(" · ")}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        {profile.education.length > 0 && (
          <Section icon={<GraduationCap className={iconClass} aria-hidden />} title="Formations">
            <ul className="space-y-1.5 text-sm">
              {profile.education.map((edu, i) => (
                <li key={`${edu.degree}-${edu.period}-${i}`} className="text-slate-300">
                  {edu.degree}
                  <span className="text-slate-400">{[edu.institution, edu.period].filter(Boolean).map((v) => ` · ${v}`).join("")}</span>
                  {edu.details && <span className="block text-xs text-slate-500">{edu.details}</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {profile.languages && profile.languages.length > 0 && (
          <Section icon={<Languages className={iconClass} aria-hidden />} title="Langues">
            <ul className="space-y-1 text-sm text-slate-300">
              {profile.languages.map((l) => (
                <li key={l.language}>
                  {l.language}
                  {l.level && <span className="text-slate-400"> · {l.level}</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {profile.certifications && profile.certifications.length > 0 && (
          <Section icon={<Award className={iconClass} aria-hidden />} title="Certifications">
            <ul className="space-y-1 text-sm text-slate-300">
              {profile.certifications.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </Section>
        )}
        {profile.interests && profile.interests.length > 0 && (
          <Section icon={<Heart className={iconClass} aria-hidden />} title="Centres d'intérêt">
            <Chips items={profile.interests} tone="slate" />
          </Section>
        )}
      </div>
      {method && <p className="text-xs text-slate-500">Extraction : {METHOD_LABELS[method] ?? method}. Vérifiez les informations : elles servent à personnaliser vos questions.</p>}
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
          {cv.status === "READY" && (
            <Button
              variant="ghost"
              size="sm"
              icon={<RotateCcw className="size-4" />}
              onClick={() => onRetry(cv)}
              disabled={busy}
              title="Relancer l'extraction avec la version actuelle de l'analyse"
            >
              Réanalyser
            </Button>
          )}
          <Button variant="ghost" size="sm" aria-label={`Supprimer ${cv.originalFilename}`} icon={<Trash2 className="size-4 text-rose-300" />} onClick={() => onDelete(cv)} disabled={busy} />
        </div>
      </div>
      {cv.status === "ANALYZING" && <CvAnalysisProgress step={cv.analysisStep} />}
      {cv.status === "FAILED" && cv.errorMessage && (
        <Alert tone="danger" className="mt-3">
          {cv.errorMessage}
        </Alert>
      )}
      {open && cv.profile && (
        <div className="mt-4">
          <CvProfileView profile={cv.profile} method={cv.extractionMethod} />
        </div>
      )}
    </li>
  );
}
