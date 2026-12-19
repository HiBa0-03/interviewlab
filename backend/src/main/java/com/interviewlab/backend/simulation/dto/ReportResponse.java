package com.interviewlab.backend.simulation.dto;

import com.interviewlab.backend.simulation.AnswerMode;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ReportResponse(
        UUID simulationId,
        BigDecimal globalScore,
        CriteriaScores criteriaScores,
        List<String> strengths,
        List<String> improvements,
        String summary,
        Instant generatedAt,
        List<QuestionEvaluation> evaluations
) {

    public record CriteriaScores(double relevance, double accuracy, double completeness, double clarity) {
    }

    public record QuestionEvaluation(
            UUID questionId,
            int orderNumber,
            String questionText,
            String answerContent,
            AnswerMode mode,
            CriteriaScores scores,
            BigDecimal scoreGlobal,
            String feedback
    ) {
    }
}
