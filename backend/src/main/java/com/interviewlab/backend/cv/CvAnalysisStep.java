package com.interviewlab.backend.cv;

/** Étapes de l'analyse d'un CV, dans l'ordre, affichées au candidat comme progression réelle. */
public enum CvAnalysisStep {
    /** En file d'attente (un autre traitement IA est en cours). */
    QUEUED,
    /** Lecture du PDF : extraction directe du texte, OCR seulement si le PDF est une image. */
    EXTRACTING_TEXT,
    /** Structuration des rubriques par le modèle d'IA (uniquement si l'extraction directe ne suffit pas). */
    STRUCTURING,
    /** Enregistrement du profil. */
    SAVING
}
