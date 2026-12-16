export const APP_NAME = "InterviewLab";

/**
 * Taille maximale d'un CV (Mo), contrôlée dans le navigateur avant l'envoi.
 * Le backend refait ce contrôle (BNF-03) : les deux valeurs doivent rester identiques.
 * 5 Mo est la valeur de départ de la conception ; la taille définitive reste à arrêter (annexe A, point 7).
 */
export const MAX_PDF_SIZE_MB = Number(process.env.NEXT_PUBLIC_MAX_PDF_SIZE_MB) > 0 ? Number(process.env.NEXT_PUBLIC_MAX_PDF_SIZE_MB) : 5;
