package com.interviewlab.backend.security;

import com.interviewlab.backend.config.AppProperties;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Le JWT est stocké dans un cookie httpOnly (inaccessible au JavaScript, donc protégé contre le vol par XSS).
 * SameSite=Lax : le navigateur ne l'envoie pas sur les requêtes POST venant d'un autre site (protection CSRF).
 */
@Component
public class AuthCookieService {

    private final AppProperties.Jwt jwt;

    public AuthCookieService(AppProperties properties) {
        this.jwt = properties.jwt();
    }

    public String cookieName() {
        return jwt.cookieName();
    }

    public ResponseCookie create(String token) {
        return build(token, jwt.expiration());
    }

    public ResponseCookie clear() {
        return build("", Duration.ZERO);
    }

    private ResponseCookie build(String value, Duration maxAge) {
        return ResponseCookie.from(jwt.cookieName(), value)
                .httpOnly(true)
                .secure(jwt.cookieSecure())
                .sameSite("Lax")
                .path("/")
                .maxAge(maxAge)
                .build();
    }
}
