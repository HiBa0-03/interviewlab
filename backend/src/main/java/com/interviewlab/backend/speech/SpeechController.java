package com.interviewlab.backend.speech;

import com.interviewlab.backend.ai.AiClient;
import com.interviewlab.backend.ai.AiServiceException;
import com.interviewlab.backend.common.ApiException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

/**
 * Réponse à la voix (option du cahier des charges) : l'audio enregistré dans le navigateur est transcrit
 * en texte par le Service IA (Whisper). Le candidat relit et corrige le texte avant de l'envoyer.
 */
@RestController
@RequestMapping("/api/speech")
@Tag(name = "Voix")
public class SpeechController {

    private static final long MAX_AUDIO_BYTES = 10L * 1024 * 1024;

    public record TranscriptionResponse(String text) {
    }

    private final AiClient aiClient;

    public SpeechController(AiClient aiClient) {
        this.aiClient = aiClient;
    }

    @PostMapping(value = "/transcriptions", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Transcrire une réponse orale en texte")
    public TranscriptionResponse transcribe(@RequestPart("audio") MultipartFile audio) throws IOException {
        if (audio.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FILE", "L'enregistrement audio est vide.");
        }
        if (audio.getSize() > MAX_AUDIO_BYTES) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE",
                    "L'enregistrement audio est trop long.");
        }
        try {
            String filename = audio.getOriginalFilename() == null ? "answer.webm" : audio.getOriginalFilename();
            return new TranscriptionResponse(aiClient.transcribe(audio.getBytes(), filename));
        } catch (AiServiceException e) {
            throw toApiException(e);
        }
    }

    /** Distingue un enregistrement illisible (à refaire) d'un moteur de transcription indisponible. */
    static ApiException toApiException(AiServiceException e) {
        return switch (e.getUpstreamStatus()) {
            case 400, 422 -> new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "AUDIO_UNREADABLE", e.getMessage());
            case 413 -> new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE", e.getMessage());
            default -> new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "SPEECH_UNAVAILABLE",
                    e.getMessage() + " Vous pouvez réessayer ou répondre par écrit.");
        };
    }
}
