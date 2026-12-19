package com.interviewlab.backend.simulation.dto;

import java.util.UUID;

/** Question telle qu'envoyée au navigateur : les points clés attendus ne sont jamais exposés. */
public record QuestionItem(UUID id, int orderNumber, String questionText, boolean answered) {
}
