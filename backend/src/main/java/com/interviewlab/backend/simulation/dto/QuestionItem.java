package com.interviewlab.backend.simulation.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.interviewlab.backend.simulation.AnswerMode;

import java.util.UUID;

/**
 * Question telle qu'envoyée au navigateur : les points clés attendus ne sont jamais exposés.
 * La réponse déjà enregistrée est renvoyée pour pouvoir reprendre l'entretien sans perdre l'historique.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record QuestionItem(UUID id, int orderNumber, String questionText, boolean answered, String category,
                           String answerContent, AnswerMode answerMode, Boolean skipped) {

    public QuestionItem(UUID id, int orderNumber, String questionText, boolean answered) {
        this(id, orderNumber, questionText, answered, null, null, null, null);
    }
}
