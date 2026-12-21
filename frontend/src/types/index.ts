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

// Profil extrait du CV. Les champs ajoutés en V2 sont optionnels : un CV analysé par la V1 reste affichable.
export interface CvExperience {
  title: string;
  company: string;
  period: string;
  description: string;
  achievements?: string[];
  technologies?: string[];
}

export interface CvEducation {
  degree: string;
  institution: string;
  period: string;
  details?: string;
}

export interface CvProject {
  name: string;
  description: string;
  technologies: string[];
  period?: string;
  achievements?: string[];
}

export interface CvProfile {
  headline?: string;
  summary?: string;
  skills: string[];
  skillGroups?: { category: string; items: string[] }[];
  softSkills?: string[];
  experiences: CvExperience[];
  education: CvEducation[];
  projects: CvProject[];
  languages?: { language: string; level: string }[];
  interests?: string[];
  certifications?: string[];
}

/** Étape en cours pendant l'analyse d'un CV. */
export type CvAnalysisStep = "QUEUED" | "EXTRACTING_TEXT" | "STRUCTURING" | "SAVING";

export interface Cv {
  id: string;
  originalFilename: string;
  status: CvStatus;
  profile?: CvProfile;
  errorMessage?: string;
  uploadedAt: string;
  analysisStep?: CvAnalysisStep;
  /** TEXT, OCR, TEXT_AI, OCR_AI ou CACHE (CV identique déjà analysé). */
  extractionMethod?: string;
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
  /** Catégorie de la question (RH / comportementale ou technique). */
  category?: "HR" | "TECHNICAL";
  /** Réponse déjà enregistrée (permet de reprendre un entretien sans perdre l'historique). */
  answerContent?: string;
  answerMode?: AnswerMode;
  skipped?: boolean;
}

export interface SimulationDetail extends SimulationSummary {
  questions: QuestionItem[];
  errorMessage?: string;
  startedAt?: string;
  endedAt?: string;
  /** Réponses déjà évaluées (pendant EVALUATING). */
  evaluatedCount?: number;
}

export interface CreateSimulationInput {
  cvId: string;
  interviewType: InterviewType;
  targetPosition: string;
}

export interface AnswerInput {
  mode: AnswerMode;
  content: string;
  /** Question passée volontairement par le candidat (notée 0, avec une réponse d'exemple dans le rapport). */
  skipped?: boolean;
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
  // Champs V2 (absents des rapports produits par la V1).
  category?: "HR" | "TECHNICAL";
  skipped?: boolean;
  answerQuality?: "ANSWERED" | "NO_ANSWER" | "SKIPPED";
  expectedPoints?: string[];
  justification?: Partial<Record<keyof CriteriaScores, string>>;
  coveredPoints?: string[];
  missingPoints?: string[];
  improvedAnswer?: string;
  advice?: string;
}

export interface ReportHistoryEntry {
  simulationId: string;
  interviewType: InterviewType;
  targetPosition: string;
  completedAt: string;
  globalScore: number;
  criteriaScores: CriteriaScores;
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
  // Champs V2 (optionnels).
  interviewType?: InterviewType;
  targetPosition?: string;
  level?: string;
  technicalScore?: number;
  behavioralScore?: number;
  communicationScore?: number;
  technicalAssessment?: string;
  behavioralAssessment?: string;
  communicationAssessment?: string;
  recommendations?: string[];
  skippedQuestions?: number;
  voiceAnswers?: number;
  history?: ReportHistoryEntry[];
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
