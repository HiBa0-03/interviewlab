package com.interviewlab.backend.simulation.dto;

import com.interviewlab.backend.simulation.SimulationStatus;

/** nextOrderNumber = null quand toutes les questions ont reçu une réponse (passage en évaluation). */
public record AnswerResultResponse(Integer nextOrderNumber, SimulationStatus status) {
}
