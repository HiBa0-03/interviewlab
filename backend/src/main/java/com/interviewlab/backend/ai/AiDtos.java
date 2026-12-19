package com.interviewlab.backend.ai;

import com.interviewlab.backend.cv.dto.CvProfile;

import java.util.List;

/** Corps des requêtes et réponses échangées avec le Service IA (FastAPI). */
public final class AiDtos {

    private AiDtos() {
    }

    public record GenerateQuestionsRequest(
            CvProfile profile,
            String interviewType,
            String targetPosition,
            int questionCount
    ) {
    }

    public record GeneratedQuestion(String questionText, List<String> expectedPoints) {
    }

    public record GenerateQuestionsResponse(List<GeneratedQuestion> questions) {
    }

    public record EvaluateAnswerRequest(
            String interviewType,
            String targetPosition,
            String questionText,
            List<String> expectedPoints,
            String answer
    ) {
    }

    public record EvaluateAnswerResponse(
            int relevance,
            int accuracy,
            int completeness,
            int clarity,
            String feedback
    ) {
    }

    public record CriteriaScores(double relevance, double accuracy, double completeness, double clarity) {
    }

    public record ReportItem(String questionText, String answer, double scoreGlobal, String feedback) {
    }

    public record GenerateReportRequest(
            String interviewType,
            String targetPosition,
            double globalScore,
            CriteriaScores criteriaScores,
            List<ReportItem> items
    ) {
    }

    public record GenerateReportResponse(List<String> strengths, List<String> improvements, String summary) {
    }

    public record TranscriptionResponse(String text) {
    }
}
