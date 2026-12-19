package com.interviewlab.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;
import java.util.List;

/**
 * Paramètres de l'application (préfixe "app" dans application.properties).
 */
@ConfigurationProperties(prefix = "app")
public record AppProperties(
        Jwt jwt,
        Cv cv,
        Simulation simulation,
        Ai ai,
        Cors cors
) {

    public record Jwt(
            String secret,
            Duration expiration,
            String cookieName,
            boolean cookieSecure
    ) {
    }

    public record Cv(
            String storageDir,
            int maxPdfSizeMb
    ) {
    }

    public record Simulation(
            int questionCount,
            int maxAnswerLength,
            int maxAudioSeconds,
            int pollingIntervalSeconds
    ) {
    }

    public record Ai(
            String baseUrl,
            Duration connectTimeout,
            Duration readTimeout
    ) {
    }

    public record Cors(
            List<String> allowedOrigins
    ) {
    }
}
