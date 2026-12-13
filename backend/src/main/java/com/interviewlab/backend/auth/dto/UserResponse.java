package com.interviewlab.backend.auth.dto;

import com.interviewlab.backend.user.User;
import java.time.Instant;
import java.util.UUID;

public record UserResponse(
        UUID id,
        String lastName,
        String firstName,
        String email,
        Instant createdAt
) {
    public static UserResponse from(User user) {
        return new UserResponse(
                user.getId(),
                user.getLastName(),
                user.getFirstName(),
                user.getEmail(),
                user.getCreatedAt()
        );
    }
}