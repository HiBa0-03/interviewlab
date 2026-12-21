"use client";

import { useEffect, useState } from "react";
import { IS_MOCK } from "@/lib/env";
import { configService } from "@/services";
import { MOCK_CONFIG } from "@/services/mock/config.mock";
import { DEFAULT_CONFIG } from "@/services/real/config.real";
import type { AppConfig } from "@/types";

let cached: AppConfig | null = null;
const FALLBACK: AppConfig = IS_MOCK ? MOCK_CONFIG : DEFAULT_CONFIG;

/** Paramètres de l'application (taille max du PDF, nombre de questions...). Chargés une seule fois. */
export function useAppConfig(): AppConfig {
  const [config, setConfig] = useState<AppConfig>(cached ?? FALLBACK);

  useEffect(() => {
    if (cached) return;
    let cancelled = false;
    configService.getConfig().then((loaded) => {
      cached = loaded;
      if (!cancelled) setConfig(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return config;
}
