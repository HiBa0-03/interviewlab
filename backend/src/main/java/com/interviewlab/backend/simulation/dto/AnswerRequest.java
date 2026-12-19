package com.interviewlab.backend.simulation.dto;

import com.interviewlab.backend.simulation.AnswerMode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record AnswerRequest(

        @NotNull(message = "Le mode de réponse est obligatoire.")
        AnswerMode mode,

        @NotBlank(message = "Votre réponse est vide.")
        String content

) {
}
