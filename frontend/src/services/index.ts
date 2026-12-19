// Point d'entrée unique des services : l'interface importe uniquement depuis "@/services".
// Le mode (mock ou real) est choisi par NEXT_PUBLIC_API_MODE.

import { IS_MOCK } from "@/lib/env";
import type { AuthService, ConfigService, CvService, SimulationService, SpeechService } from "./contracts";
import { mockAuthService } from "./mock/auth.mock";
import { mockConfigService } from "./mock/config.mock";
import { mockCvService } from "./mock/cv.mock";
import { mockSimulationService } from "./mock/simulation.mock";
import { mockSpeechService } from "./mock/speech.mock";
import { realAuthService } from "./real/auth.real";
import { realConfigService } from "./real/config.real";
import { realCvService } from "./real/cv.real";
import { realSimulationService } from "./real/simulation.real";
import { realSpeechService } from "./real/speech.real";

export const authService: AuthService = IS_MOCK ? mockAuthService : realAuthService;
export const cvService: CvService = IS_MOCK ? mockCvService : realCvService;
export const simulationService: SimulationService = IS_MOCK ? mockSimulationService : realSimulationService;
export const speechService: SpeechService = IS_MOCK ? mockSpeechService : realSpeechService;
export const configService: ConfigService = IS_MOCK ? mockConfigService : realConfigService;
