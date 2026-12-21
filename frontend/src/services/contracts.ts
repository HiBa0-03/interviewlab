// Contrats des services : l'interface graphique ne dépend QUE de ces interfaces.
// Deux implémentations existent : mock/ (données simulées) et real/ (backend Spring Boot).

import type {
  AnswerInput,
  AnswerResult,
  AppConfig,
  CreateSimulationInput,
  Cv,
  Page,
  RegisterInput,
  Report,
  SimulationDetail,
  SimulationSummary,
  User,
} from "@/types";

export interface AuthService {
  register(input: RegisterInput): Promise<User>;
  login(email: string, password: string): Promise<User>;
  logout(): Promise<void>;
  /** Utilisateur connecté, ou null s'il n'y a pas de session. */
  me(): Promise<User | null>;
  deleteAccount(): Promise<void>;
}

export interface CvService {
  list(): Promise<Cv[]>;
  get(id: string): Promise<Cv>;
  upload(file: File): Promise<Cv>;
  remove(id: string): Promise<void>;
  retry(id: string): Promise<Cv>;
}

export interface SimulationService {
  list(options?: { page?: number; size?: number }): Promise<Page<SimulationSummary>>;
  get(id: string): Promise<SimulationDetail>;
  create(input: CreateSimulationInput): Promise<SimulationSummary>;
  start(id: string): Promise<SimulationDetail>;
  submitAnswer(simulationId: string, questionId: string, input: AnswerInput): Promise<AnswerResult>;
  interrupt(id: string): Promise<void>;
  getReport(id: string): Promise<Report>;
  remove(id: string): Promise<void>;
  retry(id: string): Promise<SimulationDetail>;
}

export interface SpeechHandlers {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: Error) => void;
}

export interface SpeakableQuestion {
  id: string;
  text: string;
}

export interface SpeechHandle {
  cancel: () => void;
}

export interface SpeechService {
  /** Lit une question à voix haute (synthèse vocale). */
  speakQuestion(question: SpeakableQuestion, handlers: SpeechHandlers): SpeechHandle;
  /** Transforme un enregistrement audio en texte (reconnaissance vocale). `signal` permet d'annuler. */
  transcribe(audio: Blob, options?: { signal?: AbortSignal }): Promise<string>;
}

export interface ConfigService {
  getConfig(): Promise<AppConfig>;
}
