import { apiFetch } from "@/lib/api/client";
import type { AppConfig } from "@/types";
import type { ConfigService } from "../contracts";

/** Valeurs de repli (conception) si le backend ne répond pas. */
export const DEFAULT_CONFIG: AppConfig = {
  questionCount: 8,
  maxPdfSizeMb: 5,
  maxAnswerLength: 5000,
  maxAudioSeconds: 180,
  pollingIntervalSeconds: 3,
};

export const realConfigService: ConfigService = {
  async getConfig() {
    try {
      return await apiFetch<AppConfig>("/api/config");
    } catch {
      return DEFAULT_CONFIG;
    }
  },
};
