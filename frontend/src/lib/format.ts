import type { CvStatus, InterviewType, SimulationStatus } from "@/types";

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "violet";

export const INTERVIEW_TYPE_LABELS: Record<InterviewType, string> = {
  TECHNICAL: "Technique",
  HR: "RH",
  MIXED: "Mixte",
};

export const INTERVIEW_TYPE_DESCRIPTIONS: Record<InterviewType, string> = {
  TECHNICAL: "Questions sur vos compétences, vos projets et vos choix techniques.",
  HR: "Motivation, parcours, comportements en équipe et projet professionnel.",
  MIXED: "Un équilibre entre questions techniques et questions RH.",
};

export const SIMULATION_STATUS: Record<SimulationStatus, { label: string; tone: Tone }> = {
  GENERATING_QUESTIONS: { label: "Préparation", tone: "info" },
  READY: { label: "Prête", tone: "violet" },
  IN_PROGRESS: { label: "En cours", tone: "info" },
  EVALUATING: { label: "Évaluation", tone: "warning" },
  COMPLETED: { label: "Terminée", tone: "success" },
  INTERRUPTED: { label: "Interrompue", tone: "neutral" },
  FAILED: { label: "Échec", tone: "danger" },
};

export const CV_STATUS: Record<CvStatus, { label: string; tone: Tone }> = {
  ANALYZING: { label: "Analyse en cours", tone: "warning" },
  READY: { label: "Prêt", tone: "success" },
  FAILED: { label: "Échec de l'analyse", tone: "danger" },
};

export const CRITERIA_LABELS = {
  relevance: "Pertinence",
  accuracy: "Exactitude",
  completeness: "Complétude",
  clarity: "Clarté et structuration",
} as const;

/** « Entretien RH », « Entretien technique », « Entretien mixte » (le sigle RH reste en majuscules). */
export function interviewTypePhrase(type: InterviewType): string {
  return `Entretien ${type === "HR" ? "RH" : INTERVIEW_TYPE_LABELS[type].toLowerCase()}`;
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatScore(value: number): string {
  return value.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** 125 -> "02:05" */
export function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
