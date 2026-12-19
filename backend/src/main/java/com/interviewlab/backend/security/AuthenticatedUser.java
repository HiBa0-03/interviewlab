package com.interviewlab.backend.security;

import java.util.UUID;

/** Candidat connecté, extrait du jeton JWT. */
public record AuthenticatedUser(UUID id, String email) {
}
