package com.interviewlab.backend.appconfig;

import com.interviewlab.backend.config.AppProperties;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/config")
@Tag(name = "Configuration")
public class ConfigController {

    public record AppConfigResponse(
            int questionCount,
            int maxPdfSizeMb,
            int maxAnswerLength,
            int maxAudioSeconds,
            int pollingIntervalSeconds
    ) {
    }

    private final AppConfigResponse config;

    public ConfigController(AppProperties properties) {
        this.config = new AppConfigResponse(
                properties.simulation().questionCount(),
                properties.cv().maxPdfSizeMb(),
                properties.simulation().maxAnswerLength(),
                properties.simulation().maxAudioSeconds(),
                properties.simulation().pollingIntervalSeconds());
    }

    @GetMapping
    @Operation(summary = "Paramètres utiles au frontend (limites, nombre de questions...)")
    public AppConfigResponse get() {
        return config;
    }
}
