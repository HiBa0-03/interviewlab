package com.interviewlab.backend.simulation.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.interviewlab.backend.simulation.InterviewType;
import com.interviewlab.backend.simulation.SimulationStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record SimulationDetailResponse(
        UUID id,
        UUID cvId,
        InterviewType interviewType,
        String targetPosition,
        int questionCount,
        SimulationStatus status,
        Instant createdAt,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        BigDecimal globalScore,
        List<QuestionItem> questions,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        String errorMessage,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        Instant startedAt,
        @JsonInclude(JsonInclude.Include.NON_NULL)
        Instant endedAt,
        /** Nombre de réponses déjà évaluées (uniquement pendant EVALUATING, pour afficher la progression). */
        @JsonInclude(JsonInclude.Include.NON_NULL)
        Integer evaluatedCount
) {
}
