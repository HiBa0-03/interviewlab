package com.interviewlab.backend.simulation.dto;

import com.interviewlab.backend.simulation.AnswerMode;
import jakarta.validation.constraints.NotNull;

/**
 * Réponse à une question. {@code content} est obligatoire sauf si {@code skipped} est vrai
 * (question passée volontairement : notée 0, avec un exemple de réponse dans le rapport).
 */
public record AnswerRequest(

        @NotNull(message = "Le mode de réponse est obligatoire.")
        AnswerMode mode,

        String content,

        Boolean skipped

) {
    public AnswerRequest(AnswerMode mode, String content) {
        this(mode, content, false);
    }

    public boolean isSkipped() {
        return Boolean.TRUE.equals(skipped);
    }
}
