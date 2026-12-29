package com.interviewlab.backend.ai;

import com.interviewlab.backend.ai.AiDtos.*;
import com.interviewlab.backend.config.AppProperties;
import com.interviewlab.backend.cv.dto.CvProfile;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.function.Supplier;

/**
 * Client HTTP du Service IA Python/FastAPI (qui interroge lui-même Ollama).
 * Toute erreur est convertie en {@link AiServiceException} avec un message compréhensible par le candidat.
 */
@Component
public class AiClient {

    private static final Logger log = LoggerFactory.getLogger(AiClient.class);

    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public AiClient(AppProperties properties, ObjectMapper objectMapper,
                    @Value("${AI_SERVICE_API_KEY:}") String apiKey) {
        this.objectMapper = objectMapper;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(properties.ai().connectTimeout());
        factory.setReadTimeout(properties.ai().readTimeout());
        this.restClient = RestClient.builder()
                .baseUrl(properties.ai().baseUrl())
                .requestFactory(factory)
                // Clé secrète partagée avec le Service IA (variable d'environnement, jamais dans le code)
                .defaultHeader("X-API-Key", apiKey.strip())
                .build();
    }

    public CvProfile analyzeCv(byte[] pdf, String filename) {
        MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
        form.add("file", namedResource(pdf, filename));
        return call("l'analyse du CV", () -> restClient.post()
                .uri("/cv/analyze")
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .body(form)
                .retrieve()
                .body(CvProfile.class));
    }

    /** Étape rapide (sans LLM) : texte du PDF + profil structuré par règles + rubriques à compléter. */
    public CvAnalysis extractCv(byte[] pdf, String filename) {
        MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
        form.add("file", namedResource(pdf, filename));
        return call("la lecture du CV", () -> restClient.post()
                .uri("/cv/extract")
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .body(form)
                .retrieve()
                .body(CvAnalysis.class));
    }

    /** Étape LLM, seulement pour les rubriques que les règles n'ont pas su structurer. */
    public CvAnalysis structureCv(StructureCvRequest request) {
        return call("la structuration du CV", () -> restClient.post()
                .uri("/cv/structure")
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .retrieve()
                .body(CvAnalysis.class));
    }

    public GenerateQuestionsResponse generateQuestions(GenerateQuestionsRequest request) {
        return call("la génération des questions", () -> restClient.post()
                .uri("/questions/generate")
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .retrieve()
                .body(GenerateQuestionsResponse.class));
    }

    public EvaluateAnswerResponse evaluateAnswer(EvaluateAnswerRequest request) {
        return call("l'évaluation des réponses", () -> restClient.post()
                .uri("/answers/evaluate")
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .retrieve()
                .body(EvaluateAnswerResponse.class));
    }

    public GenerateReportResponse generateReport(GenerateReportRequest request) {
        return call("la génération du rapport", () -> restClient.post()
                .uri("/reports/generate")
                .contentType(MediaType.APPLICATION_JSON)
                .body(request)
                .retrieve()
                .body(GenerateReportResponse.class));
    }

    public String transcribe(byte[] audio, String filename) {
        MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
        form.add("audio", namedResource(audio, filename));
        TranscriptionResponse response = call("la transcription vocale", () -> restClient.post()
                .uri("/speech/transcribe")
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .body(form)
                .retrieve()
                .body(TranscriptionResponse.class));
        return response.text() == null ? "" : response.text().trim();
    }

    private <T> T call(String action, Supplier<T> request) {
        try {
            T result = request.get();
            if (result == null) {
                throw new AiServiceException("Le Service IA a renvoyé une réponse vide pendant " + action + ".");
            }
            return result;
        } catch (ResourceAccessException e) {
            log.warn("Service IA injoignable pendant {} : {}", action, e.getMessage());
            throw new AiServiceException("Le Service IA est indisponible (" + action + "). Réessayez dans un instant.", e);
        } catch (RestClientResponseException e) {
            log.warn("Erreur du Service IA pendant {} : HTTP {} {}", action, e.getStatusCode().value(),
                    e.getResponseBodyAsString());
            throw new AiServiceException(extractDetail(e, "Le Service IA a échoué pendant " + action + "."),
                    e.getStatusCode().value(), e);
        } catch (RestClientException e) {
            log.warn("Réponse inattendue du Service IA pendant {} : {}", action, e.getMessage());
            throw new AiServiceException("Le Service IA a renvoyé une réponse invalide pendant " + action + ".", e);
        }
    }

    /** FastAPI renvoie {"detail": "..."} : on garde ce message s'il est lisible. */
    private String extractDetail(RestClientResponseException e, String fallback) {
        try {
            JsonNode node = objectMapper.readTree(e.getResponseBodyAsString());
            JsonNode detail = node.get("detail");
            if (detail != null && detail.isString() && !detail.asString().isBlank()) {
                return detail.asString();
            }
        } catch (RuntimeException ignored) {
            // corps non JSON : message par défaut
        }
        return fallback;
    }

    private static ByteArrayResource namedResource(byte[] content, String filename) {
        return new ByteArrayResource(content) {
            @Override
            public String getFilename() {
                return filename;
            }
        };
    }
}
