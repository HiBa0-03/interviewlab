package com.interviewlab.backend.cv.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.interviewlab.backend.cv.CvStatus;

import java.time.Instant;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record CvResponse(
        UUID id,
        String originalFilename,
        CvStatus status,
        CvProfile profile,
        String errorMessage,
        Instant uploadedAt,
        /** Étape en cours pendant l'analyse : QUEUED, EXTRACTING_TEXT, STRUCTURING, SAVING. */
        String analysisStep,
        /** Méthode utilisée : TEXT, TEXT_AI, OCR, OCR_AI, CACHE (null pour un CV analysé en V1). */
        String extractionMethod
) {
}
