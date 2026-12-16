// Contrats des services : l'interface ne dépend que de ces interfaces.
// L'implémentation (real/) appelle le backend Spring Boot via /api/...

import type { CvUpload, RegisterInput, User } from "@/types";

export interface AuthService {
  register(input: RegisterInput): Promise<User>;
  login(email: string, password: string): Promise<User>;
  logout(): Promise<void>;
  /** Utilisateur connecté, ou null s'il n'y a pas de session. */
  me(): Promise<User | null>;
}

export interface CvService {
  /** Envoie un CV au format PDF (POST /api/cvs, multipart, champ « file »). */
  upload(file: File): Promise<CvUpload>;
}
