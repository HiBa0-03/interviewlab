package com.interviewlab.backend.security;

import com.interviewlab.backend.config.AppProperties;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static AppProperties props(String secret) {
        return new AppProperties(new AppProperties.Jwt(secret, Duration.ofHours(1), "IL_TOKEN", false),
                null, null, null, null);
    }

    private final JwtService jwtService = new JwtService(props("un-secret-de-test-suffisamment-long-0123456789"));

    @Test
    void generatedTokenCanBeParsed() {
        UUID id = UUID.randomUUID();
        String token = jwtService.generateToken(id, "hiba@exemple.com");

        assertThat(jwtService.parse(token)).contains(new AuthenticatedUser(id, "hiba@exemple.com"));
    }

    @Test
    void tamperedOrForeignTokenIsRejected() {
        String token = jwtService.generateToken(UUID.randomUUID(), "a@b.c");
        JwtService other = new JwtService(props("un-autre-secret-de-test-tres-long-9876543210"));

        assertThat(jwtService.parse(token + "x")).isEmpty();
        assertThat(other.parse(token)).isEmpty();
        assertThat(jwtService.parse("pas-un-jwt")).isEmpty();
    }

    @Test
    void shortSecretIsRefusedAtStartup() {
        assertThatThrownBy(() -> new JwtService(props("trop-court")))
                .isInstanceOf(IllegalStateException.class);
    }
}
