"use client";

import { useCallback, useState, type FormEvent } from "react";
import { Briefcase, Clock, ListChecks, Sparkles } from "lucide-react";
import { PreparationPanel } from "@/components/simulation/PreparationPanel";
import { Button } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/Card";
import { Alert, Skeleton } from "@/components/ui/Feedback";
import { SelectField, TextField } from "@/components/ui/Fields";
import { PageHeader, SegmentedControl } from "@/components/ui/Visuals";
import { useAppConfig } from "@/hooks/useAppConfig";
import { useAsyncData } from "@/hooks/useAsyncData";
import { getErrorMessage } from "@/lib/api/errors";
import { INTERVIEW_TYPE_DESCRIPTIONS, INTERVIEW_TYPE_LABELS } from "@/lib/format";
import { validateSimulationConfig, type FieldErrors } from "@/lib/validation";
import { cvService, simulationService } from "@/services";
import type { CreateSimulationInput, InterviewType } from "@/types";

export default function NewSimulationPage() {
  const config = useAppConfig();
  const loadCvs = useCallback(() => cvService.list(), []);
  const cvs = useAsyncData(loadCvs);
  const readyCvs = cvs.data?.filter((cv) => cv.status === "READY") ?? [];

  const [cvId, setCvId] = useState("");
  const [interviewType, setInterviewType] = useState<InterviewType>("TECHNICAL");
  const [targetPosition, setTargetPosition] = useState("");
  const [errors, setErrors] = useState<FieldErrors<keyof CreateSimulationInput>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const selectedCvId = cvId || readyCvs[0]?.id || "";

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const input = { cvId: selectedCvId, interviewType, targetPosition };
    const found = validateSimulationConfig(input);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      const created = await simulationService.create({ ...input, targetPosition: targetPosition.trim() });
      setCreatedId(created.id);
    } catch (e) {
      setFormError(getErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  const locked = createdId !== null;

  return (
    <>
      <PageHeader title="Nouvelle simulation" description="Choisissez le CV, le type d'entretien et le poste visé : les questions seront adaptées à votre profil." />

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <SectionCard title="Configuration de l'entretien" icon={<Briefcase className="size-4.5" />}>
          {cvs.loading ? (
            <div className="space-y-4">
              <Skeleton className="h-16" />
              <Skeleton className="h-24" />
              <Skeleton className="h-16" />
            </div>
          ) : cvs.error ? (
            <Alert tone="danger">{getErrorMessage(cvs.error)}</Alert>
          ) : readyCvs.length === 0 ? (
            <Alert
              tone="warning"
              title="Aucun CV prêt"
              action={
                <Button href="/cv" size="sm" variant="secondary">
                  Gérer mes CV
                </Button>
              }
            >
              Importez un CV et attendez la fin de son analyse pour configurer une simulation.
            </Alert>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-6">
              {formError && <Alert tone="danger">{formError}</Alert>}

              <SelectField label="CV utilisé" value={selectedCvId} error={errors.cvId} disabled={locked} onChange={(e) => setCvId(e.target.value)}>
                {readyCvs.map((cv) => (
                  <option key={cv.id} value={cv.id}>
                    {cv.originalFilename}
                  </option>
                ))}
              </SelectField>

              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-200">Type d&apos;entretien</p>
                <SegmentedControl
                  ariaLabel="Type d'entretien"
                  value={interviewType}
                  onChange={setInterviewType}
                  disabled={locked}
                  options={(Object.keys(INTERVIEW_TYPE_LABELS) as InterviewType[]).map((type) => ({ value: type, label: INTERVIEW_TYPE_LABELS[type] }))}
                />
                <p className="text-xs text-slate-400">{INTERVIEW_TYPE_DESCRIPTIONS[interviewType]}</p>
              </div>

              <TextField
                label="Poste visé"
                placeholder="Ex. : Développeur Java Spring Boot"
                maxLength={150}
                value={targetPosition}
                error={errors.targetPosition}
                disabled={locked}
                onChange={(e) => setTargetPosition(e.target.value)}
              />

              <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-300">
                <span className="flex items-center gap-2">
                  <ListChecks className="size-4 text-violet-300" aria-hidden /> {config.questionCount} questions
                </span>
                <span className="flex items-center gap-2">
                  <Clock className="size-4 text-violet-300" aria-hidden /> Durée indicative : 20 à 30 minutes
                </span>
              </div>

              <Button type="submit" size="lg" className="w-full" loading={submitting} disabled={locked} icon={<Sparkles className="size-4.5" />}>
                Générer l&apos;entretien
              </Button>
            </form>
          )}
        </SectionCard>

        {createdId ? (
          <PreparationPanel simulationId={createdId} />
        ) : (
          <SectionCard title="Comment ça se passe ?">
            <ol className="space-y-4 text-sm text-slate-300">
              <li>
                <span className="font-medium text-white">1. Préparation.</span> Les questions sont générées à partir de votre CV et du poste visé.
              </li>
              <li>
                <span className="font-medium text-white">2. Entretien.</span> L&apos;avatar pose chaque question à voix haute ; vous répondez à l&apos;oral ou au clavier.
              </li>
              <li>
                <span className="font-medium text-white">3. Rapport.</span> Vos réponses sont évaluées et un rapport indicatif est produit.
              </li>
            </ol>
            <p className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-slate-400">
              Un entretien interrompu ne peut pas être repris dans cette première version.
            </p>
          </SectionCard>
        )}
      </div>
    </>
  );
}
