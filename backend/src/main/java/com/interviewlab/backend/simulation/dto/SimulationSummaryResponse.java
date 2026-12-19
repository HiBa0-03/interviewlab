package com.interviewlab.backend.simulation.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.interviewlab.backend.simulation.InterviewType;
import com.interviewlab.backend.simulation.SimulationStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record SimulationSummaryResponse(
        UUID id,
        UUID cvId,
        InterviewType interviewType,
        String targetPosition,
        int questionCount,
        SimulationStatus status,
        Instant createdAt,
        /** Présent uniquement quand la simulation est COMPLETED. */
        @JsonInclude(JsonInclude.Include.NON_NULL)
        BigDecimal globalScore
) {
}
