// Types du domaine InterviewLab (étape 1 : compte et importation du CV).

export interface User {
  id: string;
  lastName: string;
  firstName: string;
  email: string;
  createdAt: string;
}

export interface RegisterInput {
  lastName: string;
  firstName: string;
  email: string;
  password: string;
}

/** Réponse du backend après l'importation d'un CV (seuls les champs utiles à l'écran sont lus). */
export interface CvUpload {
  id: string;
  originalFilename?: string;
  uploadedAt?: string;
}
