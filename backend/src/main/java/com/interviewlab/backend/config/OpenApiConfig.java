package com.interviewlab.backend.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Documentation Swagger : http://localhost:8080/swagger-ui.html
 * Après POST /api/auth/login dans Swagger, le cookie de session est envoyé automatiquement.
 */
@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI interviewLabOpenApi(AppProperties properties) {
        String cookieName = properties.jwt().cookieName();
        return new OpenAPI()
                .info(new Info()
                        .title("InterviewLab API")
                        .version("1.0")
                        .description("API REST de la plateforme InterviewLab : authentification, CV, "
                                + "simulations d'entretien, évaluation et rapports."))
                .components(new Components()
                        .addSecuritySchemes("cookieAuth", new SecurityScheme()
                                .type(SecurityScheme.Type.APIKEY)
                                .in(SecurityScheme.In.COOKIE)
                                .name(cookieName))
                        .addSecuritySchemes("bearerAuth", new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT")))
                .addSecurityItem(new SecurityRequirement().addList("cookieAuth"))
                .addSecurityItem(new SecurityRequirement().addList("bearerAuth"));
    }
}
