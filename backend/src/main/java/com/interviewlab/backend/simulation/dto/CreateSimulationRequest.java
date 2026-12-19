package com.interviewlab.backend.simulation.dto;

import com.interviewlab.backend.simulation.InterviewType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record CreateSimulationRequest(

        @NotNull(message = "Choisissez un CV.")
        UUID cvId,

        @NotNull(message = "Choisissez un type d'entretien.")
        InterviewType interviewType,

        @NotBlank(message = "Le poste visé est obligatoire.")
        @Size(max = 150, message = "Le poste visé ne doit pas dépasser 150 caractères.")
        String targetPosition

) {
}
