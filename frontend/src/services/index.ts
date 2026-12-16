// Point d'entrée unique des services : l'interface importe uniquement depuis "@/services".

import type { AuthService, CvService } from "./contracts";
import { realAuthService } from "./real/auth.real";
import { realCvService } from "./real/cv.real";

export const authService: AuthService = realAuthService;
export const cvService: CvService = realCvService;
