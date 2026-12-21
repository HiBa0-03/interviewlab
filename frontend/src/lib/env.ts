/**
 * Mode des services :
 *  - "real" (défaut) : appels HTTP vers le backend Spring Boot via /api/... (données réelles PostgreSQL).
 *  - "mock"          : données simulées enregistrées dans le navigateur (localStorage).
 *                      Uniquement pour une démonstration de l'interface sans backend.
 *
 * Variable d'environnement (lue à la compilation) : NEXT_PUBLIC_API_MODE=real | mock
 */
export const API_MODE: "mock" | "real" = process.env.NEXT_PUBLIC_API_MODE === "mock" ? "mock" : "real";
export const IS_MOCK = API_MODE === "mock";

export const APP_NAME = "InterviewLab";

export const MAX_PDF_SIZE_MB = 5;
