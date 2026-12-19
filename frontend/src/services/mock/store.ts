// Mini "base de données" du mode démo, enregistrée dans localStorage.
// Rien n'est envoyé sur Internet : tout reste dans le navigateur.

import type { AnswerMode, Cv, InterviewType, Report, SimulationStatus, User } from "@/types";
import { buildQuestions, buildReport, sampleProfile } from "./data";

const STORAGE_KEY = "interviewlab.mock.v1";

// Durées des traitements simulés (en millisecondes)
const CV_ANALYSIS_MS = 2500;
const GENERATION_MS = 2800;
const EVALUATION_MS = 3500;

export const DEMO_EMAIL = "demo@interviewlab.test";
export const DEMO_PASSWORD = "Demo12345";

export interface MockUser extends User {
  passwordHash: string;
}
export interface MockCv extends Cv {
  userId: string;
  uploadedAtMs: number;
}
export interface MockQuestion {
  id: string;
  orderNumber: number;
  questionText: string;
}
export interface MockAnswer {
  questionId: string;
  mode: AnswerMode;
  content: string;
}
export interface MockSimulation {
  id: string;
  userId: string;
  cvId: string | null;
  interviewType: InterviewType;
  targetPosition: string;
  questionCount: number;
  status: SimulationStatus;
  createdAt: string;
  createdAtMs: number;
  startedAt?: string;
  endedAt?: string;
  endedAtMs?: number;
  errorMessage?: string;
  retried?: boolean;
  questions: MockQuestion[];
  answers: MockAnswer[];
  report?: Report;
}
export interface MockDb {
  seeded: boolean;
  sessionUserId: string | null;
  users: MockUser[];
  cvs: MockCv[];
  simulations: MockSimulation[];
}

export const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function uid(): string {
  return crypto.randomUUID();
}

export async function hashPassword(password: string): Promise<string> {
  const bytes = new TextEncoder().encode(`interviewlab-demo:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function emptyDb(): MockDb {
  return { seeded: false, sessionUserId: null, users: [], cvs: [], simulations: [] };
}

function readDb(): MockDb {
  if (typeof window === "undefined") return emptyDb();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as MockDb) : emptyDb();
  } catch {
    return emptyDb();
  }
}

export function saveDb(db: MockDb): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // stockage plein ou indisponible : le mode démo continue sans persistance
  }
}

/** Fait avancer dans le temps les traitements simulés (analyse du CV, génération, évaluation). */
function advance(db: MockDb): boolean {
  const now = Date.now();
  let changed = false;

  for (const cv of db.cvs) {
    if (cv.status === "ANALYZING" && now - cv.uploadedAtMs >= CV_ANALYSIS_MS) {
      if (cv.originalFilename.toLowerCase().includes("fail")) {
        cv.status = "FAILED";
        cv.errorMessage = "Le texte du CV n'a pas pu être lu (échec simulé : le nom du fichier contient « fail »).";
      } else {
        cv.status = "READY";
        cv.profile = sampleProfile();
      }
      changed = true;
    }
  }

  for (const sim of db.simulations) {
    if (sim.status === "GENERATING_QUESTIONS" && now - sim.createdAtMs >= GENERATION_MS) {
      if (sim.targetPosition.toLowerCase().includes("echec") && !sim.retried) {
        sim.status = "FAILED";
        sim.errorMessage = "La génération des questions a échoué (échec simulé : le poste contient « echec »).";
      } else {
        sim.questions = buildQuestions(sim.interviewType, sim.targetPosition, sim.questionCount).map((q) => ({
          id: uid(),
          ...q,
        }));
        sim.status = "READY";
      }
      changed = true;
    }
    if (sim.status === "EVALUATING" && sim.endedAtMs !== undefined && now - sim.endedAtMs >= EVALUATION_MS) {
      sim.report = buildReport(sim);
      sim.status = "COMPLETED";
      changed = true;
    }
  }
  return changed;
}

async function seed(db: MockDb): Promise<void> {
  const userId = uid();
  const now = Date.now();
  const day = 86_400_000;
  db.users.push({
    id: userId,
    lastName: "Demo",
    firstName: "Camille",
    email: DEMO_EMAIL,
    createdAt: new Date(now - 20 * day).toISOString(),
    passwordHash: await hashPassword(DEMO_PASSWORD),
  });

  const cvId = uid();
  db.cvs.push({
    id: cvId,
    userId,
    originalFilename: "cv_camille_demo.pdf",
    status: "READY",
    profile: sampleProfile(),
    uploadedAt: new Date(now - 14 * day).toISOString(),
    uploadedAtMs: now - 14 * day,
  });

  const makeCompleted = (
    daysAgo: number,
    type: InterviewType,
    position: string,
    answerLengths: number[],
  ): MockSimulation => {
    const createdAtMs = now - daysAgo * day;
    const questions = buildQuestions(type, position, 8).map((q) => ({ id: uid(), ...q }));
    const sim: MockSimulation = {
      id: uid(),
      userId,
      cvId,
      interviewType: type,
      targetPosition: position,
      questionCount: 8,
      status: "COMPLETED",
      createdAt: new Date(createdAtMs).toISOString(),
      createdAtMs,
      startedAt: new Date(createdAtMs + 60_000).toISOString(),
      endedAt: new Date(createdAtMs + 25 * 60_000).toISOString(),
      endedAtMs: createdAtMs + 25 * 60_000,
      questions,
      answers: questions.map((q, i) => ({
        questionId: q.id,
        mode: i % 3 === 0 ? ("VOICE" as const) : ("TEXT" as const),
        content:
          "Voici un exemple de réponse enregistrée pour la démonstration. ".repeat(
            Math.max(1, Math.round(answerLengths[i % answerLengths.length] / 60)),
          ),
      })),
    };
    sim.report = buildReport(sim);
    return sim;
  };

  db.simulations.push(
    makeCompleted(2, "TECHNICAL", "Développeur Java Spring Boot", [300, 220, 180, 260, 150, 320, 240, 200]),
    makeCompleted(6, "HR", "Ingénieur logiciel junior", [120, 160, 90, 140, 200, 110, 130, 150]),
  );

  const interrupted: MockSimulation = {
    id: uid(),
    userId,
    cvId,
    interviewType: "MIXED",
    targetPosition: "Ingénieur DevOps",
    questionCount: 8,
    status: "INTERRUPTED",
    createdAt: new Date(now - 9 * day).toISOString(),
    createdAtMs: now - 9 * day,
    startedAt: new Date(now - 9 * day + 60_000).toISOString(),
    endedAt: new Date(now - 9 * day + 8 * 60_000).toISOString(),
    questions: buildQuestions("MIXED", "Ingénieur DevOps", 8).map((q) => ({ id: uid(), ...q })),
    answers: [],
  };
  db.simulations.push(interrupted);
  db.seeded = true;
}

/** Point d'entrée de tous les services mock : charge la base, la remplit au premier lancement, fait avancer le temps. */
export async function getDb(): Promise<MockDb> {
  const db = readDb();
  if (!db.seeded) {
    await seed(db);
    saveDb(db);
  }
  if (advance(db)) saveDb(db);
  return db;
}

export function requireUser(db: MockDb): MockUser {
  const user = db.users.find((u) => u.id === db.sessionUserId);
  if (!user) throw new Error("UNAUTHENTICATED");
  return user;
}

export function toPublicUser(user: MockUser): User {
  return {
    id: user.id,
    lastName: user.lastName,
    firstName: user.firstName,
    email: user.email,
    createdAt: user.createdAt,
  };
}
