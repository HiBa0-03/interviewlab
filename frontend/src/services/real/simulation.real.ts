import { apiFetch } from "@/lib/api/client";
import type { AnswerResult, Page, Report, SimulationDetail, SimulationSummary } from "@/types";
import type { SimulationService } from "../contracts";

export const realSimulationService: SimulationService = {
  list: ({ page = 0, size = 10 } = {}) => apiFetch<Page<SimulationSummary>>(`/api/simulations?page=${page}&size=${size}`),
  get: (id) => apiFetch<SimulationDetail>(`/api/simulations/${id}`),
  create: (input) => apiFetch<SimulationSummary>("/api/simulations", { method: "POST", json: input }),
  start: (id) => apiFetch<SimulationDetail>(`/api/simulations/${id}/start`, { method: "POST" }),
  submitAnswer: (simulationId, questionId, input) =>
    apiFetch<AnswerResult>(`/api/simulations/${simulationId}/questions/${questionId}/answer`, {
      method: "POST",
      json: input,
    }),
  interrupt: (id) => apiFetch<void>(`/api/simulations/${id}/interrupt`, { method: "POST" }),
  getReport: (id) => apiFetch<Report>(`/api/simulations/${id}/report`),
  remove: (id) => apiFetch<void>(`/api/simulations/${id}`, { method: "DELETE" }),
  retry: (id) => apiFetch<SimulationDetail>(`/api/simulations/${id}/retry`, { method: "POST" }),
};
