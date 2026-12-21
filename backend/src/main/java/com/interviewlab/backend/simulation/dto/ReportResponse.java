package com.interviewlab.backend.simulation.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.interviewlab.backend.simulation.AnswerMode;
import com.interviewlab.backend.simulation.InterviewType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Rapport d'une simulation terminée. Les champs ajoutés en V2 sont optionnels : un rapport produit par la V1
 * (sans détails) reste lisible, ils sont alors absents ou vides.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ReportResponse(
        UUID simulationId,
        BigDecimal globalScore,
        CriteriaScores criteriaScores,
        List<String> strengths,
        List<String> improvements,
        String summary,
        Instant generatedAt,
        List<QuestionEvaluation> evaluations,
        InterviewType interviewType,
        String targetPosition,
        /** Niveau indicatif (Insuffisant, À renforcer, Correct, Bon, Très bon). */
        String level,
        BigDecimal technicalScore,
        BigDecimal behavioralScore,
        BigDecimal communicationScore,
        String technicalAssessment,
        String behavioralAssessment,
        String communicationAssessment,
        List<String> recommendations,
        Integer skippedQuestions,
        Integer voiceAnswers,
        /** Simulations terminées précédentes du même utilisateur (de la plus récente à la plus ancienne). */
        List<HistoryEntry> history
) {

    public record CriteriaScores(double relevance, double accuracy, double completeness, double clarity) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record QuestionEvaluation(
            UUID questionId,
            int orderNumber,
            String questionText,
            String answerContent,
            AnswerMode mode,
            CriteriaScores scores,
            BigDecimal scoreGlobal,
            String feedback,
            String category,
            Boolean skipped,
            String answerQuality,
            List<String> expectedPoints,
            Map<String, String> justification,
            List<String> coveredPoints,
            List<String> missingPoints,
            String improvedAnswer,
            String advice
    ) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record HistoryEntry(
            UUID simulationId,
            InterviewType interviewType,
            String targetPosition,
            Instant completedAt,
            BigDecimal globalScore,
            CriteriaScores criteriaScores
    ) {
    }
}
