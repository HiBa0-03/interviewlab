import { ApiError } from "@/lib/api/errors";
import type { Page, SimulationDetail, SimulationSummary } from "@/types";
import type { SimulationService } from "../contracts";
import { MOCK_CONFIG } from "./config.mock";
import { delay, getDb, requireUser, saveDb, uid, type MockDb, type MockSimulation } from "./store";

const toSummary = (sim: MockSimulation): SimulationSummary => ({
  id: sim.id,
  cvId: sim.cvId,
  interviewType: sim.interviewType,
  targetPosition: sim.targetPosition,
  questionCount: sim.questionCount,
  status: sim.status,
  createdAt: sim.createdAt,
  globalScore: sim.report?.globalScore,
});

const toDetail = (sim: MockSimulation): SimulationDetail => ({
  ...toSummary(sim),
  errorMessage: sim.errorMessage,
  startedAt: sim.startedAt,
  endedAt: sim.endedAt,
  // Les "points clés attendus" ne sont jamais envoyés au navigateur (comme dans l'API réelle).
  questions: sim.questions.map((q) => ({
    id: q.id,
    orderNumber: q.orderNumber,
    questionText: q.questionText,
    answered: sim.answers.some((a) => a.questionId === q.id),
  })),
});

function findOwned(db: MockDb, id: string): MockSimulation {
  const user = requireUser(db);
  const sim = db.simulations.find((s) => s.id === id && s.userId === user.id);
  if (!sim) throw new ApiError(404, "SIMULATION_NOT_FOUND", "Simulation introuvable.");
  return sim;
}

export const mockSimulationService: SimulationService = {
  async list({ page = 0, size = 10 } = {}) {
    await delay(350);
    const db = await getDb();
    const user = requireUser(db);
    const all = db.simulations.filter((s) => s.userId === user.id).sort((a, b) => b.createdAtMs - a.createdAtMs);
    const items = all.slice(page * size, page * size + size).map(toSummary);
    const result: Page<SimulationSummary> = {
      items,
      page,
      size,
      totalItems: all.length,
      totalPages: Math.max(1, Math.ceil(all.length / size)),
    };
    return result;
  },

  async get(id) {
    const db = await getDb();
    return toDetail(findOwned(db, id));
  },

  async create(input) {
    await delay(500);
    const db = await getDb();
    const user = requireUser(db);
    const cv = db.cvs.find((c) => c.id === input.cvId && c.userId === user.id);
    if (!cv || cv.status !== "READY") {
      throw new ApiError(409, "CV_NOT_READY", "Le CV choisi n'est pas prêt : attendez la fin de l'analyse.");
    }
    const now = Date.now();
    const sim: MockSimulation = {
      id: uid(),
      userId: user.id,
      cvId: cv.id,
      interviewType: input.interviewType,
      targetPosition: input.targetPosition.trim(),
      questionCount: MOCK_CONFIG.questionCount,
      status: "GENERATING_QUESTIONS",
      createdAt: new Date(now).toISOString(),
      createdAtMs: now,
      questions: [],
      answers: [],
    };
    db.simulations.push(sim);
    saveDb(db);
    return toSummary(sim);
  },

  async start(id) {
    await delay(250);
    const db = await getDb();
    const sim = findOwned(db, id);
    if (sim.status === "READY") {
      sim.status = "IN_PROGRESS";
      sim.startedAt = new Date().toISOString();
      saveDb(db);
    } else if (sim.status !== "IN_PROGRESS") {
      throw new ApiError(409, "INVALID_STATE", "Cette simulation ne peut pas être démarrée.");
    }
    return toDetail(sim);
  },

  async submitAnswer(simulationId, questionId, input) {
    await delay(400);
    const db = await getDb();
    const sim = findOwned(db, simulationId);
    if (sim.status !== "IN_PROGRESS") {
      throw new ApiError(409, "INVALID_STATE", "Cette simulation n'est pas en cours.");
    }
    const question = sim.questions.find((q) => q.id === questionId);
    if (!question) throw new ApiError(404, "QUESTION_NOT_FOUND", "Question introuvable.");
    if (sim.answers.some((a) => a.questionId === questionId)) {
      throw new ApiError(409, "ALREADY_ANSWERED", "Cette question a déjà reçu une réponse.");
    }
    const skipped = input.skipped === true;
    const content = skipped ? "" : input.content.trim();
    if (!content && !skipped) {
      throw new ApiError(400, "VALIDATION_ERROR", "Les données envoyées sont invalides.", {
        content: "Votre réponse est vide.",
      });
    }
    if (content.length > MOCK_CONFIG.maxAnswerLength) {
      throw new ApiError(400, "VALIDATION_ERROR", "Les données envoyées sont invalides.", {
        content: `La réponse ne doit pas dépasser ${MOCK_CONFIG.maxAnswerLength} caractères.`,
      });
    }
    sim.answers.push({ questionId, mode: input.mode, content });

    const next = sim.questions.find((q) => !sim.answers.some((a) => a.questionId === q.id));
    if (!next) {
      sim.status = "EVALUATING";
      sim.endedAt = new Date().toISOString();
      sim.endedAtMs = Date.now();
    }
    saveDb(db);
    return { nextOrderNumber: next ? next.orderNumber : null, status: sim.status };
  },

  async interrupt(id) {
    await delay(300);
    const db = await getDb();
    const sim = findOwned(db, id);
    if (sim.status === "READY" || sim.status === "IN_PROGRESS") {
      sim.status = "INTERRUPTED";
      sim.endedAt = new Date().toISOString();
      saveDb(db);
    }
  },

  async getReport(id) {
    await delay(350);
    const db = await getDb();
    const sim = findOwned(db, id);
    if (!sim.report) throw new ApiError(404, "REPORT_NOT_FOUND", "Aucun rapport n'est disponible pour cette simulation.");
    return sim.report;
  },

  async remove(id) {
    await delay(350);
    const db = await getDb();
    const sim = findOwned(db, id);
    db.simulations = db.simulations.filter((s) => s.id !== sim.id);
    saveDb(db);
  },

  async retry(id) {
    await delay(300);
    const db = await getDb();
    const sim = findOwned(db, id);
    if (sim.status !== "FAILED") throw new ApiError(409, "INVALID_STATE", "Seule une simulation en échec peut être relancée.");
    sim.errorMessage = undefined;
    sim.retried = true;
    if (sim.questions.length === 0) {
      sim.status = "GENERATING_QUESTIONS";
      sim.createdAtMs = Date.now();
    } else {
      sim.status = "EVALUATING";
      sim.endedAtMs = Date.now();
    }
    saveDb(db);
    return toDetail(sim);
  },
};
