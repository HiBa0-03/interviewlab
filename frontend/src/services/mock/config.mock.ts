import type { AppConfig } from "@/types";
import type { ConfigService } from "../contracts";

/** Valeurs initiales de la conception (paramètres configurables côté backend). */
export const MOCK_CONFIG: AppConfig = {
  questionCount: 8,
  maxPdfSizeMb: 5,
  maxAnswerLength: 5000,
  maxAudioSeconds: 180,
  // 1 seconde en mode démo pour que les écrans réagissent vite ; 3 secondes dans la conception réelle.
  pollingIntervalSeconds: 1,
};

export const mockConfigService: ConfigService = {
  async getConfig() {
    return MOCK_CONFIG;
  },
};
