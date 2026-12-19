// Types du domaine InterviewLab.
// Ils reprennent les noms des champs de l'API REST décrite dans le document de conception.

export type InterviewType = "TECHNICAL" | "HR" | "MIXED";
export type CvStatus = "ANALYZING" | "READY" | "FAILED";
export type SimulationStatus =
  | "GENERATING_QUESTIONS"
  | "READY"
  | "IN_PROGRESS"
  | "EVALUATING"
  | "COMPLETED"
  | "INTERRUPTED"
  | "FAILED";
export type AnswerMode = "VOICE" | "TEXT";
/** États de l'avatar 3D (voir conception : IDLE, SPEAKING, LISTENING). */
export type AvatarState = "IDLE" | "SPEAKING" | "LISTENING";

export interface User {
  id: string;
  lastName: string;
  firstName: string;
  email: string;
  createdAt: string;
}

export interface RegisterInput {
  lastName: string;
  firstName: string;
  email: string;
  password: string;
}

export interface CvProfile {
  skills: string[];
  experiences: { title: string; company: string; period: string; description: string }[];
  education: { degree: string; institution: string; period: string }[];
  projects: { name: string; description: string; technologies: string[] }[];
}

export interface Cv {
  id: string;
  originalFilename: string;
  status: CvStatus;
  profile?: CvProfile;
  errorMessage?: string;
  uploadedAt: string;
}

export interface CriteriaScores {
  relevance: number;
  accuracy: number;
  completeness: number;
  clarity: number;
}

export interface SimulationSummary {
  id: string;
  cvId: string | null;
  interviewType: InterviewType;
  targetPosition: string;
  questionCount: number;
  status: SimulationStatus;
  createdAt: string;
  /** Présent uniquement quand la simulation est COMPLETED. */
  globalScore?: number;
}

export interface QuestionItem {
  id: string;
  orderNumber: number;
  questionText: string;
  answered: boolean;
}

export interface SimulationDetail extends SimulationSummary {
  questions: QuestionItem[];
  errorMessage?: string;
  startedAt?: string;
  endedAt?: string;
}

export interface CreateSimulationInput {
  cvId: string;
  interviewType: InterviewType;
  targetPosition: string;
}

export interface AnswerInput {
  mode: AnswerMode;
  content: string;
}

export interface AnswerResult {
  nextOrderNumber: number | null;
  status: SimulationStatus;
}

export interface QuestionEvaluation {
  questionId: string;
  orderNumber: number;
  questionText: string;
  answerContent: string;
  mode: AnswerMode;
  scores: CriteriaScores;
  scoreGlobal: number;
  feedback: string;
}

export interface Report {
  simulationId: string;
  globalScore: number;
  criteriaScores: CriteriaScores;
  strengths: string[];
  improvements: string[];
  summary: string;
  generatedAt: string;
  evaluations: QuestionEvaluation[];
}

export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

/** Paramètres fournis par le backend (GET /api/config). */
export interface AppConfig {
  questionCount: number;
  maxPdfSizeMb: number;
  maxAnswerLength: number;
  maxAudioSeconds: number;
  pollingIntervalSeconds: number;
}
