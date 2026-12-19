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
        Instant uploadedAt
) {
}
