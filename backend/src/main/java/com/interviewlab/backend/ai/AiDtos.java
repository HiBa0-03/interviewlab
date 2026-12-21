package com.interviewlab.backend.ai;

import com.interviewlab.backend.cv.dto.CvProfile;

import java.util.List;
import java.util.Map;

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

    /** category : HR ou TECHNICAL ; focus : éléments du CV sur lesquels la question s'appuie. */
    public record GeneratedQuestion(String questionText, List<String> expectedPoints, String category, String focus) {
        public GeneratedQuestion(String questionText, List<String> expectedPoints) {
            this(questionText, expectedPoints, null, null);
        }
    }

    public record GenerateQuestionsResponse(List<GeneratedQuestion> questions) {
    }

    public record EvaluateAnswerRequest(
            String interviewType,
            String targetPosition,
            String questionText,
            List<String> expectedPoints,
            String answer,
            String category,
            String focus,
            String mode,
            boolean skipped
    ) {
        public EvaluateAnswerRequest(String interviewType, String targetPosition, String questionText,
                                     List<String> expectedPoints, String answer) {
            this(interviewType, targetPosition, questionText, expectedPoints, answer, null, null, "TEXT", false);
        }
    }

    public record EvaluateAnswerResponse(
            int relevance,
            int accuracy,
            int completeness,
            int clarity,
            String feedback,
            Map<String, String> justification,
            List<String> coveredPoints,
            List<String> missingPoints,
            String improvedAnswer,
            String advice,
            String answerQuality
    ) {
        public EvaluateAnswerResponse(int relevance, int accuracy, int completeness, int clarity, String feedback) {
            this(relevance, accuracy, completeness, clarity, feedback, null, null, null, null, null, null);
        }
    }

    public record CriteriaScores(double relevance, double accuracy, double completeness, double clarity) {
    }

    public record ReportItem(String questionText, String answer, double scoreGlobal, String feedback,
                             String category, boolean skipped, CriteriaScores scores,
                             List<String> coveredPoints, List<String> missingPoints) {
        public ReportItem(String questionText, String answer, double scoreGlobal, String feedback) {
            this(questionText, answer, scoreGlobal, feedback, null, false, null, List.of(), List.of());
        }
    }

    public record GenerateReportRequest(
            String interviewType,
            String targetPosition,
            double globalScore,
            CriteriaScores criteriaScores,
            List<ReportItem> items,
            Double technicalScore,
            Double behavioralScore,
            int voiceAnswers
    ) {
        public GenerateReportRequest(String interviewType, String targetPosition, double globalScore,
                                     CriteriaScores criteriaScores, List<ReportItem> items) {
            this(interviewType, targetPosition, globalScore, criteriaScores, items, null, null, 0);
        }
    }

    public record GenerateReportResponse(
            List<String> strengths,
            List<String> improvements,
            String summary,
            String technicalAssessment,
            String behavioralAssessment,
            String communicationAssessment,
            List<String> recommendations,
            String level,
            List<String> consistencyWarnings
    ) {
        public GenerateReportResponse(List<String> strengths, List<String> improvements, String summary) {
            this(strengths, improvements, summary, null, null, null, null, null, null);
        }
    }

    /** Résultat de l'extraction (/cv/extract) ou de la structuration (/cv/structure) d'un CV. */
    public record CvAnalysis(CvProfile profile, String method, List<String> needsAi, List<String> sectionsFound,
                             String text, long durationMs) {
    }

    public record StructureCvRequest(String text, CvProfile profile, List<String> needsAi, String method) {
    }

    public record TranscriptionResponse(String text) {
    }
}
