package com.interviewlab.backend.simulation;

/**
 * Cycle de vie d'une simulation :
 * GENERATING_QUESTIONS -> READY -> IN_PROGRESS -> EVALUATING -> COMPLETED.
 * INTERRUPTED : arrêtée par le candidat. FAILED : le Service IA a échoué (relance possible).
 */
public enum SimulationStatus {
    GENERATING_QUESTIONS,
    READY,
    IN_PROGRESS,
    EVALUATING,
    COMPLETED,
    INTERRUPTED,
    FAILED
}
